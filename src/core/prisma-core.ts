// Prisma-backed CoreService. Same behaviour as fake.ts, durable and safe under concurrency.
import type { Prisma } from "@prisma/client";
import type { CoreService } from "../contracts/core";
import { LIMITS, tierGrants } from "../contracts/rules";
import type { Developer, Idea, Plan, Project, QuotaKind, Release, StoredResearch, Tier, User } from "../contracts/types";
import { getPrisma, type Db } from "./db";

const COUNTER = { research: "researchUsed", agentTest: "agentTestsUsed", sandboxMinutes: "sandboxMinutesUsed" } as const;

const notFound = (what: string) => new Error(`not found: ${what}`);
const hasCode = (e: unknown, code: string) => typeof e === "object" && e !== null && (e as { code?: unknown }).code === code;

/** SQLite allows one writer at a time; concurrent writers can fail with a busy/locked error that is safe to retry. */
function isBusy(e: unknown): boolean {
  if (hasCode(e, "P1008") || hasCode(e, "P2034")) return true;
  const msg = e instanceof Error ? e.message : "";
  return /database is locked|SQLITE_BUSY|Socket timeout|write conflict|deadlock/i.test(msg);
}
async function retryBusy<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (!isBusy(e) || attempt >= 12) throw e;
      await new Promise((r) => setTimeout(r, 10 * (attempt + 1) + Math.random() * 20));
    }
  }
}

/**
 * SQLite has one writer. Parallel interactive transactions queue inside Prisma and can hit its maxWait/timeout on a slow
 * machine (H-A1-002), so within this process write transactions run one at a time through a per-client queue.
 */
const TX_OPTIONS = { maxWait: 15_000, timeout: 15_000 } as const;
const queues = new WeakMap<object, Promise<unknown>>();
function serialTx<T>(db: Db, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  const run = () => db.$transaction(fn, TX_OPTIONS);
  const prev = queues.get(db) ?? Promise.resolve();
  const next = prev.then(run, run);
  queues.set(db, next.catch(() => undefined));
  return next;
}

const monthStartUtc = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

type DevRow = Prisma.DeveloperGetPayload<object>;
const toDeveloper = (d: DevRow): Developer => ({
  id: d.id, userId: d.userId, plan: d.plan as Plan, planPeriodEnd: d.planPeriodEnd,
  storeId: d.storeId, apiKeyEnc: d.apiKeyEnc, claimTokenEnc: d.claimTokenEnc,
  webhookSecretEnc: d.webhookSecretEnc, storeExpiresAt: d.storeExpiresAt, splitId: d.splitId,
  commissionPercent: d.commissionPercent, commissionAcceptedAt: d.commissionAcceptedAt,
  researchUsed: d.researchUsed, agentTestsUsed: d.agentTestsUsed, sandboxMinutesUsed: d.sandboxMinutesUsed,
});
const toRelease = (r: Prisma.ReleaseGetPayload<object>): Release => ({
  id: r.id, projectId: r.projectId, version: r.version, stage: r.stage as Release["stage"],
  repoUrl: r.repoUrl, subdir: r.subdir, checkStatus: r.checkStatus as Release["checkStatus"], published: r.published,
});

export function createPrismaCore(db: Db = getPrisma()): CoreService {
  /** Run an update that must hit an existing row; Prisma P2025 becomes "not found". */
  const mustExist = async <T>(what: string, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      if (hasCode(e, "P2025")) throw notFound(what);
      throw e;
    }
  };

  const impl: CoreService = {
    async getUser(id) {
      const u = await db.user.findUnique({ where: { id } });
      return u ? ({ id: u.id, name: u.name, role: u.role } as User) : null;
    },
    async getIdea(id) {
      const i = await db.idea.findUnique({ where: { id } });
      return i ? ({ id: i.id, communityId: i.communityId, title: i.title, body: i.body } as Idea) : null;
    },
    async getDeveloper(id) {
      const d = await db.developer.findUnique({ where: { id } });
      return d ? toDeveloper(d) : null;
    },
    async getDeveloperByUser(userId) {
      const d = await db.developer.findUnique({ where: { userId } });
      return d ? toDeveloper(d) : null;
    },
    async getDeveloperByStoreId(storeId) {
      if (!storeId) return null;
      const d = await db.developer.findUnique({ where: { storeId } });
      return d ? toDeveloper(d) : null;
    },
    async saveDeveloperStore(developerId, s) {
      await mustExist(developerId, () => db.developer.update({
        where: { id: developerId },
        data: {
          storeId: s.storeId, apiKeyEnc: s.apiKeyEnc, claimTokenEnc: s.claimTokenEnc,
          webhookSecretEnc: s.webhookSecretEnc, storeExpiresAt: s.storeExpiresAt, splitId: s.splitId,
          commissionPercent: s.commissionPercent, commissionAcceptedAt: s.commissionAcceptedAt,
        },
      }));
    },
    async setDeveloperPlan(developerId, plan, periodEnd) {
      await mustExist(developerId, () => db.developer.update({ where: { id: developerId }, data: { plan, planPeriodEnd: periodEnd } }));
    },

    async getProject(id) {
      const p = await db.project.findUnique({ where: { id } });
      return p ? toProject(p) : null;
    },
    async listProjectsByDeveloper(developerId) {
      const rows = await db.project.findMany({ where: { developerId }, orderBy: { createdAt: "asc" } });
      return rows.map(toProject);
    },
    async getTier(projectId, kind) {
      const t = await db.tier.findUnique({ where: { projectId_kind: { projectId, kind } } });
      return t ? ({ projectId: t.projectId, kind: t.kind, creemProductId: t.creemProductId, priceCents: t.priceCents } as Tier) : null;
    },
    async setTier(t) {
      const data = { creemProductId: t.creemProductId, priceCents: t.priceCents };
      await db.tier.upsert({
        where: { projectId_kind: { projectId: t.projectId, kind: t.kind } },
        create: { projectId: t.projectId, kind: t.kind, ...data },
        update: data,
      });
    },

    async claimEvent(eventId, payload) {
      try {
        await db.webhookEvent.create({ data: { eventId, payload } });
        return true;
      } catch (e) {
        if (hasCode(e, "P2002")) return false;
        throw e;
      }
    },
    async recordSale(sale) {
      try {
        return await serialTx(db, async (tx) => {
          if (await tx.sale.findUnique({ where: { eventId: sale.eventId } })) return { duplicate: true };
          await tx.sale.create({ data: { ...sale } });
          const reward = await tx.reward.findFirst({
            where: {
              projectId: sale.projectId,
              minAmount: { lte: sale.amountCents },
              OR: [{ quantity: null }, { quantity: { gt: 0 } }],
            },
            orderBy: [{ minAmount: "desc" }, { id: "asc" }],
          });
          if (reward) {
            let granted = true;
            if (reward.quantity !== null) {
              const dec = await tx.reward.updateMany({ where: { id: reward.id, quantity: { gt: 0 } }, data: { quantity: { decrement: 1 } } });
              granted = dec.count === 1;
            }
            if (granted) await tx.rewardClaim.create({ data: { rewardId: reward.id, userId: sale.userId, saleEventId: sale.eventId } });
          }
          return { duplicate: false };
        });
      } catch (e) {
        // A concurrent identical event won the insert race.
        if (hasCode(e, "P2002")) return { duplicate: true };
        throw e;
      }
    },
    async reverseSale(eventId) {
      await serialTx(db, async (tx) => {
        const flipped = await tx.sale.updateMany({ where: { eventId, splitStatus: { not: "reversed" } }, data: { splitStatus: "reversed" } });
        if (flipped.count === 0) return;
        const claims = await tx.rewardClaim.findMany({ where: { saleEventId: eventId } });
        await tx.rewardClaim.deleteMany({ where: { saleEventId: eventId } });
        for (const c of claims) {
          await tx.reward.updateMany({ where: { id: c.rewardId, quantity: { not: null } }, data: { quantity: { increment: 1 } } });
        }
      });
    },
    async grantEntitlement(userId, projectId, tier, periodEnd) {
      await db.entitlement.upsert({
        where: { userId_projectId_tier: { userId, projectId, tier } },
        create: { userId, projectId, tier, status: "active", periodEnd },
        update: { status: "active", periodEnd },
      });
    },
    async revokeEntitlement(userId, projectId, tier, at) {
      await db.entitlement.updateMany({
        where: { userId, projectId, tier },
        data: at === null ? { status: "revoked" } : { periodEnd: at },
      });
    },
    async hasAccess(userId, projectId, need) {
      const now = new Date();
      const rows = await db.entitlement.findMany({
        where: { userId, projectId, status: "active", OR: [{ periodEnd: null }, { periodEnd: { gt: now } }] },
      });
      return rows.some((r) => tierGrants(r.tier as Tier["kind"], need));
    },

    async consumeQuota(developerId, kind: QuotaKind, amount) {
      const dev = await db.developer.findUnique({ where: { id: developerId } });
      if (!dev) throw notFound(developerId);
      const now = new Date();
      const plan: Plan = dev.plan === "pro" && (dev.planPeriodEnd === null || dev.planPeriodEnd > now) ? "pro" : "free";
      const limit = LIMITS[plan][kind];
      const field = COUNTER[kind];
      const monthStart = monthStartUtc(now);
      // Monthly reset; the guard on quotaPeriodStart makes it happen exactly once even when calls race.
      await db.developer.updateMany({
        where: { id: developerId, quotaPeriodStart: { lt: monthStart } },
        data: { researchUsed: 0, agentTestsUsed: 0, sandboxMinutesUsed: 0, quotaPeriodStart: monthStart },
      });
      const readUsed = async () => {
        const d = await db.developer.findUnique({ where: { id: developerId } });
        if (!d) throw notFound(developerId);
        return d[field];
      };
      if (amount <= 0) return { ok: true, remaining: Math.max(0, limit - (await readUsed())) };
      // Single conditional UPDATE: the check and the increment cannot be separated by another writer.
      const res = await db.developer.updateMany({
        where: { id: developerId, [field]: { lte: limit - amount } } as Prisma.DeveloperWhereInput,
        data: { [field]: { increment: amount } } as Prisma.DeveloperUpdateManyMutationInput,
      });
      const used = await readUsed();
      return { ok: res.count === 1, remaining: Math.max(0, limit - used) };
    },

    async refundQuota(developerId, kind: QuotaKind, amount) {
      if (amount <= 0) return;
      const field = COUNTER[kind];
      // Two conditional updates so the counter never goes below zero, even when calls race.
      await db.developer.updateMany({ where: { id: developerId, [field]: { gte: amount } } as Prisma.DeveloperWhereInput, data: { [field]: { decrement: amount } } as Prisma.DeveloperUpdateManyMutationInput });
      await db.developer.updateMany({ where: { id: developerId, [field]: { gt: 0, lt: amount } } as Prisma.DeveloperWhereInput, data: { [field]: 0 } as Prisma.DeveloperUpdateManyMutationInput });
    },

    async listIdeas(communityId) {
      const rows = await db.idea.findMany({ where: { communityId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
      return rows.map((i): Idea => ({ id: i.id, communityId: i.communityId, title: i.title, body: i.body }));
    },
    async searchDevelopers(query) {
      // Platform developers first: match any word of the query against name or bio. Never returns emails (none are stored).
      const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2).slice(0, 8);
      if (words.length === 0) return [];
      const rows = await db.developer.findMany({ take: 200, orderBy: { id: "asc" } });
      const users = await db.user.findMany({ where: { id: { in: rows.map((d) => d.userId) } } });
      const names = new Map(users.map((u) => [u.id, u.name]));
      return rows
        .map((d) => ({ id: d.id, name: names.get(d.userId) ?? "Developer", bio: d.bio, profileUrl: null as string | null }))
        .filter((d) => words.some((w) => d.name.toLowerCase().includes(w) || d.bio.toLowerCase().includes(w)))
        .slice(0, 20);
    },
    async getResearch(key) {
      const r = await db.research.findUnique({ where: { key } });
      return r ? ({ key: r.key, type: r.type, json: JSON.parse(r.json), sources: JSON.parse(r.sources) } as StoredResearch) : null;
    },
    async saveResearch(r) {
      const data = { type: r.type, json: JSON.stringify(r.json ?? null), sources: JSON.stringify(r.sources) };
      await db.research.upsert({ where: { key: r.key }, create: { key: r.key, ...data }, update: data });
    },
    async createRelease(r) {
      const row = await db.release.create({
        data: { projectId: r.projectId, version: r.version, stage: r.stage, repoUrl: r.repoUrl, subdir: r.subdir, checkStatus: "pending", published: false },
      });
      return toRelease(row);
    },
    async getRelease(id) {
      const r = await db.release.findUnique({ where: { id } });
      return r ? toRelease(r) : null;
    },
    async updateRelease(id, patch) {
      const data: Prisma.ReleaseUpdateInput = {};
      if (patch.checkStatus !== undefined) data.checkStatus = patch.checkStatus;
      if (patch.published !== undefined) data.published = patch.published;
      return toRelease(await mustExist(id, () => db.release.update({ where: { id }, data })));
    },
    async saveSandboxRun(run) {
      await db.sandboxRun.create({ data: { releaseId: run.releaseId, boatId: run.boatId, state: run.state, url: run.url } });
    },
    async saveTestReport(report) {
      await db.testReport.create({ data: { releaseId: report.releaseId, promptId: report.promptId, json: JSON.stringify(report.json ?? null) } });
    },
    async getTestReport(releaseId) {
      const r = await db.testReport.findFirst({ where: { releaseId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
      return r ? { promptId: r.promptId, json: JSON.parse(r.json) } : null;
    },
    async addFeedItem(item) {
      await db.feedItem.create({ data: { projectId: item.projectId, type: item.type, title: item.title, url: item.url } });
    },
  };

  // Retry every operation on SQLite busy/locked errors (each operation is atomic, so a retry is safe).
  const wrapped = {} as Record<string, unknown>;
  for (const [name, fn] of Object.entries(impl)) {
    wrapped[name] = (...args: unknown[]) => retryBusy(() => (fn as (...a: unknown[]) => Promise<unknown>)(...args));
  }
  return wrapped as unknown as CoreService;
}

function toProject(p: Prisma.ProjectGetPayload<object>): Project {
  return {
    id: p.id, developerId: p.developerId, communityId: p.communityId, ideaId: p.ideaId, name: p.name,
    repoUrl: p.repoUrl, rightsConfirmed: p.rightsConfirmed, demoReleaseId: p.demoReleaseId,
  };
}
