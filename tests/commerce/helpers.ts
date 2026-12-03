// Test helpers for the A3 webhook tests: fixtures, a spying CoreService, a second developer.
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CoreService } from "../../src/contracts/core";
import { SEED } from "../../src/contracts/seed-ids";
import type { Developer, Project, SaleInput, TierKind } from "../../src/contracts/types";
import { createFakeCore } from "../../src/core/fake";

export const DEV_STORE = "sto_dev_test";
export const OTHER_STORE = "sto_other_dev";
export const OTHER_DEV = "d_other";
export const OTHER_PROJECT = "p_other";
export const COMMISSION_PERCENT = 8;
export const NOW = new Date("2026-12-03T12:00:00.000Z");
export const PERIOD_END = new Date("2030-01-03T10:00:00.000Z");
export const WEBHOOK_SECRET = "whsec_test_secret";

/** Fixture event as a plain mutable object (deep copy each call). */
export function fixture(name: string): any {
  return JSON.parse(readFileSync(join(__dirname, "fixtures", `webhook-${name}.json`), "utf8"));
}

/** Copy of an event with another id (a different delivery, not a redelivery). */
export function withId(event: any, id: string): any {
  return { ...structuredClone(event), id };
}

export function sign(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

export interface TestCore {
  core: CoreService;
  /** Successful calls only (a call that threw is not recorded). */
  calls: {
    grants: { userId: string; projectId: string; tier: TierKind; periodEnd: Date | null }[];
    revokes: { userId: string; projectId: string; tier: TierKind; at: Date | null }[];
    /** every recordSale call with the core's answer */
    sales: { sale: SaleInput; duplicate: boolean }[];
    reversals: string[];
  };
  /** Make the next grantEntitlement call throw once, before it changes anything. */
  failGrantOnce(): void;
}

/**
 * Fake core plus: the SEED developer owns store DEV_STORE (commission 8%, split "split_test" unless
 * splitId is null), and a SECOND developer (d_other, store OTHER_STORE) owns project p_other.
 */
export function makeTestCore(opts: { splitId?: string | null; openTiers?: boolean } = {}): TestCore {
  const base = createFakeCore();
  const splitId = opts.splitId === undefined ? "split_test" : opts.splitId;
  const store = {
    storeId: DEV_STORE, apiKeyEnc: "enc:key", claimTokenEnc: "enc:claim", webhookSecretEnc: "enc:secret",
    storeExpiresAt: null, splitId, commissionPercent: COMMISSION_PERCENT, commissionAcceptedAt: NOW,
  };
  // saveDeveloperStore on the fake is synchronous in effect (Object.assign inside an async fn).
  const ready = Promise.all([
    base.saveDeveloperStore(SEED.developer, store),
    // Open tiers whose product ids match the fixtures; webhooks grant only for the stored product.
    ...(opts.openTiers === false ? [] : [SEED.project, OTHER_PROJECT]).flatMap((projectId) => [
      base.setTier({ projectId, kind: "backer", creemProductId: "prod_backer_test", priceCents: 300 }),
      base.setTier({ projectId, kind: "beta", creemProductId: "prod_beta_test", priceCents: 800 }),
      base.setTier({ projectId, kind: "premium", creemProductId: "prod_premium_test", priceCents: 1500 }),
    ]),
  ]);

  const other: Developer = {
    id: OTHER_DEV, userId: "u_other_dev", plan: "free", planPeriodEnd: null, storeId: OTHER_STORE,
    apiKeyEnc: "enc:key2", claimTokenEnc: null, webhookSecretEnc: "enc:secret2", storeExpiresAt: null,
    splitId: "split_other", commissionPercent: 10, commissionAcceptedAt: NOW,
    researchUsed: 0, agentTestsUsed: 0, sandboxMinutesUsed: 0,
  };
  const otherProject: Project = {
    id: OTHER_PROJECT, developerId: OTHER_DEV, communityId: SEED.communities.modding, ideaId: null,
    name: "Other game", repoUrl: "", rightsConfirmed: true, demoReleaseId: null,
  };

  const calls: TestCore["calls"] = { grants: [], revokes: [], sales: [], reversals: [] };
  let failGrant = false;
  // The fake's claim set cannot be released; keep our own so releaseEvent works like the Prisma core's.
  const claimed = new Set<string>();

  const core: CoreService = {
    ...base,
    async claimEvent(id) { if (claimed.has(id)) return false; claimed.add(id); return true; },
    async releaseEvent(id) { claimed.delete(id); },
    async getDeveloper(id) { await ready; return id === OTHER_DEV ? other : base.getDeveloper(id); },
    async getDeveloperByUser(u) { await ready; return u === other.userId ? other : base.getDeveloperByUser(u); },
    async getDeveloperByStoreId(s) { await ready; return s === OTHER_STORE ? other : base.getDeveloperByStoreId(s); },
    async getProject(id) { await ready; return id === OTHER_PROJECT ? otherProject : base.getProject(id); },
    async listProjectsByDeveloper(d) { return d === OTHER_DEV ? [otherProject] : base.listProjectsByDeveloper(d); },
    async recordSale(sale) {
      const r = await base.recordSale(sale);
      calls.sales.push({ sale, duplicate: r.duplicate });
      return r;
    },
    async reverseSale(eventId) { await base.reverseSale(eventId); calls.reversals.push(eventId); },
    async grantEntitlement(userId, projectId, tier, periodEnd) {
      if (failGrant) { failGrant = false; throw new Error("simulated storage failure"); }
      await base.grantEntitlement(userId, projectId, tier, periodEnd);
      calls.grants.push({ userId, projectId, tier, periodEnd });
    },
    async revokeEntitlement(userId, projectId, tier, at) {
      await base.revokeEntitlement(userId, projectId, tier, at);
      calls.revokes.push({ userId, projectId, tier, at });
    },
  };
  return { core, calls, failGrantOnce() { failGrant = true; } };
}

/** Number of sales that were really new (not answered as duplicate). */
export const newSales = (t: TestCore) => t.calls.sales.filter((s) => !s.duplicate);
