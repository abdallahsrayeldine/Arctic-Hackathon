// Acceptance tests for the Prisma CoreService: idempotency, atomic quotas, entitlements, rewards, goal, round trips.
import { afterAll, describe, expect, it } from "vitest";
import type { SaleInput, TierKind } from "../../src/contracts/types";
import { SEED } from "../../src/contracts/seed-ids";
import { createPrismaCore } from "../../src/core/prisma-core";
import type { Db } from "../../src/core/db";
import { closeDb, freshDb } from "./helpers";

afterAll(closeDb);

const u = SEED.users.supporter;
const p = SEED.project;
const dev = SEED.developer;
const DAY = 86_400_000;
const past = () => new Date(Date.now() - DAY);
const future = () => new Date(Date.now() + DAY);

const sale = (eventId: string, amountCents: number, over: Partial<SaleInput> = {}): SaleInput => ({
  eventId, userId: u, projectId: p, tier: "backer", amountCents, commissionCents: Math.round(amountCents / 10), splitStatus: "calculated", ...over,
});

/** Remove seeded rewards, claims and sales on the seed project so reward and goal tests start from nothing. */
async function clearRewardState(db: Db) {
  await db.rewardClaim.deleteMany({});
  await db.reward.deleteMany({ where: { projectId: p } });
  await db.sale.deleteMany({ where: { projectId: p } });
}
const makeReward = (db: Db, minAmount: number, quantity: number | null, description = `r${minAmount}`) =>
  db.reward.create({ data: { projectId: p, minAmount, quantity, description } });
const claimsFor = (db: Db, eventId: string) => db.rewardClaim.findMany({ where: { saleEventId: eventId } });
const goalTotal = async (db: Db) => (await db.sale.findMany({ where: { projectId: p, NOT: { splitStatus: "reversed" } } })).reduce((s, x) => s + x.amountCents, 0);

describe("duplicate webhook events", () => {
  it("claims the same event id once and rejects the second", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    expect(await c.claimEvent("evt_dup", "{}")).toBe(true);
    expect(await c.claimEvent("evt_dup", "{}")).toBe(false);
    await c.releaseEvent!("evt_dup");
    await c.releaseEvent!("evt_never_claimed"); // no throw
    expect(await c.claimEvent("evt_dup", "{}")).toBe(true); // a retried webhook can be claimed again
    expect(await db.webhookEvent.count({ where: { eventId: "evt_dup" } })).toBe(1);
  });

  it("creates one Sale row and one reward claim when the same sale is recorded twice", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    const reward = await makeReward(db, 1000, 5);
    const first = await c.recordSale(sale("evt_twice", 1500));
    const second = await c.recordSale(sale("evt_twice", 1500));
    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(await db.sale.count({ where: { eventId: "evt_twice" } })).toBe(1);
    expect(await claimsFor(db, "evt_twice")).toHaveLength(1);
    expect((await db.reward.findUniqueOrThrow({ where: { id: reward.id } })).quantity).toBe(4);
  });

  it("creates one Sale row when the same event is recorded concurrently", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    const results = await Promise.all([c.recordSale(sale("evt_par", 1000)), c.recordSale(sale("evt_par", 1000))]);
    expect(results.filter((r) => !r.duplicate)).toHaveLength(1);
    expect(results.filter((r) => r.duplicate)).toHaveLength(1);
    expect(await db.sale.count({ where: { eventId: "evt_par" } })).toBe(1);
  });
});

describe("quota concurrency", () => {
  it("lets exactly one of two parallel agentTest calls through a limit of 1", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    const results = await Promise.all([c.consumeQuota(dev, "agentTest", 1), c.consumeQuota(dev, "agentTest", 1)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect((await db.developer.findUniqueOrThrow({ where: { id: dev } })).agentTestsUsed).toBe(1);
  });

  it("lets exactly three of ten parallel 10-minute sandbox calls through the Free limit of 30", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    const results = await Promise.all(Array.from({ length: 10 }, () => c.consumeQuota(dev, "sandboxMinutes", 10)));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect((await db.developer.findUniqueOrThrow({ where: { id: dev } })).sandboxMinutesUsed).toBe(30);
  });

  it("reports remaining quota after a successful and a refused call", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    expect(await c.consumeQuota(dev, "research", 3)).toEqual({ ok: true, remaining: 2 });
    const refused = await c.consumeQuota(dev, "research", 3);
    expect(refused.ok).toBe(false);
    expect(refused.remaining).toBe(2);
    expect((await db.developer.findUniqueOrThrow({ where: { id: dev } })).researchUsed).toBe(3);
  });
});

describe("plan limits and monthly reset", () => {
  it("limits a Pro developer whose plan period ended in the past like Free", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await c.setDeveloperPlan(dev, "pro", past());
    expect((await c.consumeQuota(dev, "agentTest", 1)).ok).toBe(true);
    expect((await c.consumeQuota(dev, "agentTest", 1)).ok).toBe(false);
    expect((await c.consumeQuota(dev, "research", 6)).ok).toBe(false);
  });

  it("gives a Pro developer with no period end the Pro limit", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await c.setDeveloperPlan(dev, "pro", null);
    expect((await c.consumeQuota(dev, "research", 6)).ok).toBe(true);
    expect((await c.consumeQuota(dev, "agentTest", 2)).ok).toBe(true);
  });

  it("gives a Pro developer with a future period end the Pro limit", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await c.setDeveloperPlan(dev, "pro", future());
    expect((await c.consumeQuota(dev, "research", 6)).ok).toBe(true);
    expect((await c.consumeQuota(dev, "sandboxMinutes", 100)).ok).toBe(true);
  });

  it("restarts the counters when the quota period started in a previous month", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    const now = new Date();
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 15, 12);
    await db.developer.update({ where: { id: dev }, data: { quotaPeriodStart: lastMonth, researchUsed: 5, agentTestsUsed: 1, sandboxMinutesUsed: 30 } });
    expect((await c.consumeQuota(dev, "agentTest", 1)).ok).toBe(true);
    const after = await db.developer.findUniqueOrThrow({ where: { id: dev } });
    expect(after.agentTestsUsed).toBe(1);
    expect(after.researchUsed).toBe(0);
    expect(after.sandboxMinutesUsed).toBe(0);
    expect(after.quotaPeriodStart.getFullYear()).toBe(now.getFullYear());
    expect(after.quotaPeriodStart.getMonth()).toBe(now.getMonth());
    expect((await c.consumeQuota(dev, "agentTest", 1)).ok).toBe(false);
  });

  it("keeps the counters when the quota period started in the current month", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await db.developer.update({ where: { id: dev }, data: { quotaPeriodStart: new Date(), agentTestsUsed: 1 } });
    expect((await c.consumeQuota(dev, "agentTest", 1)).ok).toBe(false);
  });
});

describe("entitlements", () => {
  it("denies access after the entitlement is revoked now", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await c.grantEntitlement(u, p, "backer", null);
    expect(await c.hasAccess(u, p, "backer")).toBe(true);
    await c.revokeEntitlement(u, p, "backer", null);
    expect(await c.hasAccess(u, p, "backer")).toBe(false);
  });

  it("denies access when the period end is in the past", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await c.grantEntitlement(u, p, "premium", past());
    expect(await c.hasAccess(u, p, "sandbox")).toBe(false);
    expect(await c.hasAccess(u, p, "backer")).toBe(false);
  });

  it("keeps access when an entitlement is revoked as of a future date", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await c.grantEntitlement(u, p, "beta", null);
    await c.revokeEntitlement(u, p, "beta", future());
    expect(await c.hasAccess(u, p, "beta")).toBe(true);
  });

  it("denies access when an entitlement is revoked as of a past date", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await c.grantEntitlement(u, p, "beta", null);
    await c.revokeEntitlement(u, p, "beta", past());
    expect(await c.hasAccess(u, p, "beta")).toBe(false);
  });

  it("gives the beta tier beta and stable access but not sandbox", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await c.grantEntitlement(u, p, "beta", null);
    expect(await c.hasAccess(u, p, "beta")).toBe(true);
    expect(await c.hasAccess(u, p, "stable")).toBe(true);
    expect(await c.hasAccess(u, p, "sandbox")).toBe(false);
  });

  it("gives the premium tier every kind of access", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await c.grantEntitlement(u, p, "premium", null);
    for (const need of ["backer", "stable", "beta", "sandbox"] as const) expect(await c.hasAccess(u, p, need)).toBe(true);
  });

  it("does not give the backer tier beta or sandbox access", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await c.grantEntitlement(u, p, "backer", null);
    expect(await c.hasAccess(u, p, "backer")).toBe(true);
    expect(await c.hasAccess(u, p, "stable")).toBe(true);
    expect(await c.hasAccess(u, p, "beta")).toBe(false);
    expect(await c.hasAccess(u, p, "sandbox")).toBe(false);
  });

  it("denies a user with no entitlement and a user entitled on another project", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await c.grantEntitlement(u, "p_other", "premium", null);
    expect(await c.hasAccess(u, p, "backer")).toBe(false);
    expect(await c.hasAccess(SEED.users.member, p, "backer")).toBe(false);
  });

  it("restores access when a revoked entitlement is granted again", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await c.grantEntitlement(u, p, "backer", null);
    await c.revokeEntitlement(u, p, "backer", null);
    await c.grantEntitlement(u, p, "backer", null);
    expect(await c.hasAccess(u, p, "backer")).toBe(true);
  });
});

describe("rewards and funding goal", () => {
  it("grants only the highest qualifying reward and decrements its quantity", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    const low = await makeReward(db, 1000, 2);
    const high = await makeReward(db, 5000, 1);
    await c.recordSale(sale("evt_r1", 1500));
    const claims = await claimsFor(db, "evt_r1");
    expect(claims.map((x) => x.rewardId)).toEqual([low.id]);
    expect(claims[0].userId).toBe(u);
    expect((await db.reward.findUniqueOrThrow({ where: { id: low.id } })).quantity).toBe(1);
    expect((await db.reward.findUniqueOrThrow({ where: { id: high.id } })).quantity).toBe(1);
  });

  it("grants the 5000 reward and not the 1000 reward for a 6000 sale", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    const low = await makeReward(db, 1000, 2);
    const high = await makeReward(db, 5000, 1);
    await c.recordSale(sale("evt_r2", 6000));
    expect((await claimsFor(db, "evt_r2")).map((x) => x.rewardId)).toEqual([high.id]);
    expect((await db.reward.findUniqueOrThrow({ where: { id: high.id } })).quantity).toBe(0);
    expect((await db.reward.findUniqueOrThrow({ where: { id: low.id } })).quantity).toBe(2);
  });

  it("grants no reward when the amount is below every minimum", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    const low = await makeReward(db, 1000, 2);
    await c.recordSale(sale("evt_r3", 999));
    expect(await claimsFor(db, "evt_r3")).toHaveLength(0);
    expect((await db.reward.findUniqueOrThrow({ where: { id: low.id } })).quantity).toBe(2);
  });

  it("falls back to the next highest qualifying reward then to none as quantities run out", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    const low = await makeReward(db, 1000, 2);
    const high = await makeReward(db, 5000, 1);
    await c.recordSale(sale("evt_a", 6000));
    await c.recordSale(sale("evt_b", 6000));
    await c.recordSale(sale("evt_c", 6000));
    await c.recordSale(sale("evt_d", 6000));
    expect((await claimsFor(db, "evt_a")).map((x) => x.rewardId)).toEqual([high.id]);
    expect((await claimsFor(db, "evt_b")).map((x) => x.rewardId)).toEqual([low.id]);
    expect((await claimsFor(db, "evt_c")).map((x) => x.rewardId)).toEqual([low.id]);
    expect(await claimsFor(db, "evt_d")).toHaveLength(0);
    expect((await db.reward.findUniqueOrThrow({ where: { id: low.id } })).quantity).toBe(0);
    expect((await db.reward.findUniqueOrThrow({ where: { id: high.id } })).quantity).toBe(0);
    expect(await db.sale.count({ where: { eventId: { in: ["evt_a", "evt_b", "evt_c", "evt_d"] } } })).toBe(4);
  });

  it("grants an unlimited reward (null quantity) without changing it", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    const r = await makeReward(db, 300, null);
    await c.recordSale(sale("evt_u1", 300));
    await c.recordSale(sale("evt_u2", 300));
    expect(await claimsFor(db, "evt_u1")).toHaveLength(1);
    expect(await claimsFor(db, "evt_u2")).toHaveLength(1);
    expect((await db.reward.findUniqueOrThrow({ where: { id: r.id } })).quantity).toBeNull();
  });

  it("marks a reversed sale, deletes its claims and restores the reward quantity", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    const low = await makeReward(db, 1000, 2);
    await c.recordSale(sale("evt_rev", 1500));
    expect((await db.reward.findUniqueOrThrow({ where: { id: low.id } })).quantity).toBe(1);
    await c.reverseSale("evt_rev");
    expect((await db.sale.findUniqueOrThrow({ where: { eventId: "evt_rev" } })).splitStatus).toBe("reversed");
    expect(await claimsFor(db, "evt_rev")).toHaveLength(0);
    expect((await db.reward.findUniqueOrThrow({ where: { id: low.id } })).quantity).toBe(2);
  });

  it("reverses a sale idempotently without restoring the quantity twice", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    const low = await makeReward(db, 1000, 2);
    await c.recordSale(sale("evt_idem", 1500));
    await c.reverseSale("evt_idem");
    await c.reverseSale("evt_idem");
    expect((await db.reward.findUniqueOrThrow({ where: { id: low.id } })).quantity).toBe(2);
    expect((await db.sale.findUniqueOrThrow({ where: { eventId: "evt_idem" } })).splitStatus).toBe("reversed");
  });

  it("stops counting a reversed amount toward the goal total", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    await c.recordSale(sale("evt_g1", 1500));
    await c.recordSale(sale("evt_g2", 2500));
    expect(await goalTotal(db)).toBe(4000);
    await c.reverseSale("evt_g1");
    expect(await goalTotal(db)).toBe(2500);
  });

  it("does not let a reversed sale's event be recorded again as a new sale", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    await c.recordSale(sale("evt_again", 1500));
    await c.reverseSale("evt_again");
    expect((await c.recordSale(sale("evt_again", 1500))).duplicate).toBe(true);
    expect(await goalTotal(db)).toBe(0);
  });
});

describe("transaction safety", () => {
  it("grants a quantity-1 reward to only one of two parallel sales with different event ids", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    const r = await makeReward(db, 1000, 1);
    await Promise.all([c.recordSale(sale("evt_p1", 1000)), c.recordSale(sale("evt_p2", 1000, { userId: SEED.users.member }))]);
    expect(await db.rewardClaim.count({ where: { rewardId: r.id } })).toBe(1);
    expect((await db.reward.findUniqueOrThrow({ where: { id: r.id } })).quantity).toBe(0);
    expect(await db.sale.count({ where: { eventId: { in: ["evt_p1", "evt_p2"] } } })).toBe(2);
  });

  it("grants a quantity-3 reward to exactly three of eight parallel sales", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    await clearRewardState(db);
    const r = await makeReward(db, 1000, 3);
    await Promise.all(Array.from({ length: 8 }, (_, i) => c.recordSale(sale(`evt_m${i}`, 1000))));
    expect(await db.rewardClaim.count({ where: { rewardId: r.id } })).toBe(3);
    expect((await db.reward.findUniqueOrThrow({ where: { id: r.id } })).quantity).toBe(0);
    expect(await db.sale.count({ where: { eventId: { startsWith: "evt_m" } } })).toBe(8);
  });
});

describe("round trips", () => {
  it("saves a developer store and finds the developer by store id", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    const store = {
      storeId: "store_abc", apiKeyEnc: "enc_key", claimTokenEnc: "enc_claim", webhookSecretEnc: "enc_hook",
      storeExpiresAt: new Date("2030-01-02T03:04:05.000Z"), splitId: "split_1", commissionPercent: 7, commissionAcceptedAt: new Date("2030-01-01T00:00:00.000Z"),
    };
    expect(await c.getDeveloperByStoreId("store_abc")).toBeNull();
    await c.saveDeveloperStore(dev, store);
    const found = await c.getDeveloperByStoreId("store_abc");
    expect(found?.id).toBe(dev);
    expect(found).toMatchObject(store);
    expect((await c.getDeveloper(dev))?.storeId).toBe("store_abc");
    expect((await c.getDeveloperByUser(SEED.users.developer))?.id).toBe(dev);
  });

  it("round-trips the developer plan and period end", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    const end = new Date(Date.now() + 5 * DAY);
    await c.setDeveloperPlan(dev, "pro", end);
    const d = await c.getDeveloper(dev);
    expect(d?.plan).toBe("pro");
    expect(d?.planPeriodEnd?.getTime()).toBe(end.getTime());
  });

  it("sets and gets a tier and updates it on a second set", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    expect(await c.getTier(p, "beta")).toBeNull();
    await c.setTier({ projectId: p, kind: "beta", creemProductId: "prod_1", priceCents: 800 });
    expect(await c.getTier(p, "beta")).toEqual({ projectId: p, kind: "beta", creemProductId: "prod_1", priceCents: 800 });
    await c.setTier({ projectId: p, kind: "beta", creemProductId: "prod_2", priceCents: 900 });
    expect(await c.getTier(p, "beta")).toEqual({ projectId: p, kind: "beta", creemProductId: "prod_2", priceCents: 900 });
    expect(await c.getTier(p, "premium" as TierKind)).toBeNull();
  });

  it("saves research and returns its json and sources, replacing on a second save", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    const key = "research:acceptance-test"; // not the seeded pulse:i_snake2048 key
    expect(await c.getResearch(key)).toBeNull();
    const r = { key, type: "pulse", json: { score: 0.8, notes: ["a", "b"], nested: { ok: true } }, sources: ["https://example.com/a", "https://example.com/b"] };
    await c.saveResearch(r);
    expect(await c.getResearch(key)).toEqual(r);
    await c.saveResearch({ ...r, json: { score: 0.1 }, sources: [] });
    expect(await c.getResearch(key)).toEqual({ ...r, json: { score: 0.1 }, sources: [] });
  });

  it("creates, updates and reads a release", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    const created = await c.createRelease({ projectId: p, version: "0.1.0", stage: "beta", repoUrl: "https://example.com/repo.git", subdir: "app" });
    expect(created).toMatchObject({ projectId: p, version: "0.1.0", stage: "beta", repoUrl: "https://example.com/repo.git", subdir: "app", checkStatus: "pending", published: false });
    expect(created.id).toBeTruthy();
    const updated = await c.updateRelease(created.id, { checkStatus: "passed", published: true });
    expect(updated).toMatchObject({ id: created.id, checkStatus: "passed", published: true, version: "0.1.0" });
    expect(await c.getRelease(created.id)).toEqual(updated);
    expect(await c.getRelease("no_such_release")).toBeNull();
  });

  it("applies a partial release patch without touching the other field", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    const created = await c.createRelease({ projectId: p, version: "1.0.0", stage: "stable", repoUrl: "", subdir: "" });
    const updated = await c.updateRelease(created.id, { checkStatus: "needs_fixes" });
    expect(updated.checkStatus).toBe("needs_fixes");
    expect(updated.published).toBe(false);
  });

  it("saves a test report, a sandbox run and a feed item", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    const rel = await c.createRelease({ projectId: p, version: "0.2.0", stage: "beta", repoUrl: "", subdir: "" });
    await expect(c.saveTestReport({ releaseId: rel.id, promptId: null, json: { passed: 3, failed: [] } })).resolves.toBeUndefined();
    await expect(c.saveTestReport({ releaseId: rel.id, promptId: "prompt_1", json: { passed: 1 } })).resolves.toBeUndefined();
    await expect(c.saveSandboxRun({ releaseId: rel.id, boatId: "boat_1", state: "running", url: null })).resolves.toBeUndefined();
    await expect(c.saveSandboxRun({ releaseId: rel.id, boatId: "boat_1", state: "ready", url: "https://example.com/run" })).resolves.toBeUndefined();
    await expect(c.addFeedItem({ projectId: p, type: "release", title: "v0.2.0", url: null })).resolves.toBeUndefined();
    expect(await db.testReport.count({ where: { releaseId: rel.id } })).toBe(2);
    expect(await db.sandboxRun.count({ where: { releaseId: rel.id } })).toBeGreaterThanOrEqual(1);
    expect(await db.feedItem.count({ where: { projectId: p, title: "v0.2.0" } })).toBe(1);
  });

  it("reads the seeded user, idea, project and projects by developer", async () => {
    const db = await freshDb(); const c = createPrismaCore(db);
    expect((await c.getUser(SEED.users.supporter))?.role).toBe("supporter");
    expect(await c.getUser("nobody")).toBeNull();
    expect((await c.getIdea(SEED.idea))?.communityId).toBe(SEED.communities.modding);
    expect((await c.getProject(p))?.developerId).toBe(dev);
    expect((await c.listProjectsByDeveloper(dev)).map((x) => x.id)).toContain(p);
    expect(await c.listProjectsByDeveloper("d_nobody")).toEqual([]);
  });
});
