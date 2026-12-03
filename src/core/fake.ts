// In-memory CoreService so every module runs before the database exists. Keep it passing the contract test.
import type { CoreService } from "../contracts/core";
import { LIMITS, tierGrants } from "../contracts/rules";
import { SEED } from "../contracts/seed-ids";
import type { Developer, Idea, Project, Release, SaleInput, StoredResearch, Tier, TierKind, User } from "../contracts/types";

export function createFakeCore(): CoreService {
  const users = new Map<string, User>([
    [SEED.users.member, { id: SEED.users.member, name: "Mia", role: "member" }],
    [SEED.users.supporter, { id: SEED.users.supporter, name: "Sam", role: "supporter" }],
    [SEED.users.developer, { id: SEED.users.developer, name: "Dev", role: "developer" }],
  ]);
  const ideas = new Map<string, Idea>([[SEED.idea, { id: SEED.idea, communityId: SEED.communities.modding, title: "Snake x 2048", body: "Eat tiles and merge them." }]]);
  const dev: Developer = { id: SEED.developer, userId: SEED.users.developer, plan: "free", planPeriodEnd: null, storeId: null, apiKeyEnc: null, claimTokenEnc: null, webhookSecretEnc: null, storeExpiresAt: null, splitId: null, commissionPercent: null, commissionAcceptedAt: null, researchUsed: 0, agentTestsUsed: 0, sandboxMinutesUsed: 0 };
  const devs = new Map([[dev.id, dev]]);
  const projects = new Map<string, Project>([[SEED.project, { id: SEED.project, developerId: dev.id, communityId: SEED.communities.modding, ideaId: SEED.idea, name: "Snake 2048", repoUrl: "", rightsConfirmed: true, demoReleaseId: null }]]);
  const tiers = new Map<string, Tier>(), events = new Set<string>(), sales = new Map<string, SaleInput>();
  const reports = new Map<string, { promptId: string | null; json: unknown }>(), ents = new Map<string, Date | null | "revoked">(), research = new Map<string, StoredResearch>(), releases = new Map<string, Release>();
  const ek = (u: string, p: string, t: TierKind) => `${u}|${p}|${t}`;
  const need = <T>(v: T | undefined, what: string): T => { if (v === undefined) throw new Error(`not found: ${what}`); return v; };
  return {
    async getUser(id) { return users.get(id) ?? null; },
    async getIdea(id) { return ideas.get(id) ?? null; },
    async getDeveloper(id) { return devs.get(id) ?? null; },
    async getDeveloperByUser(u) { return [...devs.values()].find((d) => d.userId === u) ?? null; },
    async getDeveloperByStoreId(s) { return [...devs.values()].find((d) => d.storeId === s) ?? null; },
    async saveDeveloperStore(id, store) { Object.assign(need(devs.get(id), id), store); },
    async setDeveloperPlan(id, plan, end) { Object.assign(need(devs.get(id), id), { plan, planPeriodEnd: end }); },
    async getProject(id) { return projects.get(id) ?? null; },
    async listProjectsByDeveloper(d) { return [...projects.values()].filter((p) => p.developerId === d); },
    async getTier(p, k) { return tiers.get(`${p}|${k}`) ?? null; },
    async setTier(t) { tiers.set(`${t.projectId}|${t.kind}`, t); },
    async claimEvent(id) { if (events.has(id)) return false; events.add(id); return true; },
    async releaseEvent(id) { events.delete(id); },
    async recordSale(s) { if (sales.has(s.eventId)) return { duplicate: true }; sales.set(s.eventId, s); return { duplicate: false }; },
    async reverseSale(id) { sales.delete(id); },
    async grantEntitlement(u, p, t, end) { ents.set(ek(u, p, t), end); },
    async revokeEntitlement(u, p, t, at) { if (ents.has(ek(u, p, t))) ents.set(ek(u, p, t), at ?? "revoked"); },
    async hasAccess(u, p, n) {
      return (["backer", "beta", "premium"] as const).some((t) => {
        const v = ents.get(ek(u, p, t));
        return tierGrants(t, n) && v !== undefined && v !== "revoked" && (v === null || v > new Date());
      });
    },
    async consumeQuota(id, kind, amount) {
      const d = need(devs.get(id), id);
      const field = ({ research: "researchUsed", agentTest: "agentTestsUsed", sandboxMinutes: "sandboxMinutesUsed" } as const)[kind];
      const limit = LIMITS[d.plan][kind];
      if (d[field] + amount > limit) return { ok: false, remaining: Math.max(0, limit - d[field]) };
      d[field] += amount;
      return { ok: true, remaining: limit - d[field] };
    },
    async refundQuota(id, kind, amount) {
      const d = need(devs.get(id), id);
      const field = ({ research: "researchUsed", agentTest: "agentTestsUsed", sandboxMinutes: "sandboxMinutesUsed" } as const)[kind];
      d[field] = Math.max(0, d[field] - amount);
    },
    async listIdeas(communityId) { return [...ideas.values()].filter((i) => i.communityId === communityId); },
    async searchDevelopers(query) {
      const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2);
      return [...devs.values()]
        .map((d) => ({ id: d.id, name: users.get(d.userId)?.name ?? "Developer", bio: "", profileUrl: null as string | null }))
        .filter((d) => words.some((w) => d.name.toLowerCase().includes(w)));
    },
    async getResearch(k) { return research.get(k) ?? null; },
    async saveResearch(r) { research.set(r.key, r); },
    async createRelease(r) { const rel: Release = { ...r, id: `r_${releases.size + 1}`, checkStatus: "pending", published: false }; releases.set(rel.id, rel); return rel; },
    async getRelease(id) { return releases.get(id) ?? null; },
    async updateRelease(id, patch) { return Object.assign(need(releases.get(id), id), patch); },
    async saveSandboxRun() {},
    async saveTestReport(r) { reports.set(r.releaseId, { promptId: r.promptId, json: r.json }); },
    async getTestReport(id) { return reports.get(id) ?? null; },
    async addFeedItem() {},
  };
}
