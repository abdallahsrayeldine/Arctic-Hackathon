// Every CoreService implementation must pass this. Agent 1 runs it against Prisma too.
import { describe, expect, it } from "vitest";
import type { CoreService } from "../../src/contracts/core";
import { SEED } from "../../src/contracts/seed-ids";

export function coreContract(name: string, make: () => Promise<CoreService>) {
  describe(`CoreService contract: ${name}`, () => {
    const u = SEED.users.supporter, p = SEED.project;
    it("claims an event only once", async () => {
      const c = await make();
      expect(await c.claimEvent("evt_1", "{}")).toBe(true);
      expect(await c.claimEvent("evt_1", "{}")).toBe(false);
    });
    it("releases a claimed event so a retry can claim it again", async () => {
      const c = await make();
      expect(await c.claimEvent("evt_r", "{}")).toBe(true);
      await c.releaseEvent!("evt_r");
      expect(await c.claimEvent("evt_r", "{}")).toBe(true);
    });
    it("records a sale only once", async () => {
      const c = await make();
      const s = { eventId: "evt_2", userId: u, projectId: p, tier: "backer" as const, amountCents: 1000, commissionCents: 90, splitStatus: "calculated" as const };
      expect((await c.recordSale(s)).duplicate).toBe(false);
      expect((await c.recordSale(s)).duplicate).toBe(true);
    });
    it("applies tier access rules and revocation", async () => {
      const c = await make();
      await c.grantEntitlement(u, p, "backer", null);
      expect(await c.hasAccess(u, p, "stable")).toBe(true);
      expect(await c.hasAccess(u, p, "beta")).toBe(false);
      await c.grantEntitlement(u, p, "premium", new Date(Date.now() + 60_000));
      expect(await c.hasAccess(u, p, "sandbox")).toBe(true);
      await c.revokeEntitlement(u, p, "premium", null);
      expect(await c.hasAccess(u, p, "sandbox")).toBe(false);
    });
    it("enforces the Free quota and raises it on Pro", async () => {
      const c = await make();
      expect((await c.consumeQuota(SEED.developer, "agentTest", 1)).ok).toBe(true);
      expect((await c.consumeQuota(SEED.developer, "agentTest", 1)).ok).toBe(false);
      await c.setDeveloperPlan(SEED.developer, "pro", null);
      expect((await c.consumeQuota(SEED.developer, "agentTest", 1)).ok).toBe(true);
    });
    it("refunds quota without going below zero", async () => {
      const c = await make();
      expect((await c.consumeQuota(SEED.developer, "sandboxMinutes", 20)).remaining).toBe(10);
      await c.refundQuota(SEED.developer, "sandboxMinutes", 5);
      expect((await c.consumeQuota(SEED.developer, "sandboxMinutes", 0)).remaining).toBe(15);
      await c.refundQuota(SEED.developer, "sandboxMinutes", 500);
      expect((await c.consumeQuota(SEED.developer, "sandboxMinutes", 0)).remaining).toBe(30);
    });
    it("returns the latest saved test report for a release", async () => {
      const c = await make();
      const rel = await c.createRelease({ projectId: p, version: "0.1.0", stage: "beta", repoUrl: "https://example.com/r", subdir: "" });
      expect(await c.getTestReport(rel.id)).toBeNull();
      await c.saveTestReport({ releaseId: rel.id, promptId: "p1", json: { summary: "first" } });
      await c.saveTestReport({ releaseId: rel.id, promptId: "p2", json: { summary: "second" } });
      expect(await c.getTestReport(rel.id)).toEqual({ promptId: "p2", json: { summary: "second" } });
    });
    it("lists the ideas of a community", async () => {
      const c = await make();
      const ideas = await c.listIdeas!(SEED.communities.modding);
      expect(ideas.map((i) => i.id)).toContain(SEED.idea);
      expect(ideas.every((i) => i.communityId === SEED.communities.modding)).toBe(true);
      expect(await c.listIdeas!("c_nowhere")).toEqual([]);
    });
    it("finds platform developers by name without exposing emails", async () => {
      const c = await make();
      const found = await c.searchDevelopers!("dev");
      expect(found.map((d) => d.id)).toContain(SEED.developer);
      for (const d of found) expect(Object.keys(d).sort()).toEqual(["bio", "id", "name", "profileUrl"]);
      expect(await c.searchDevelopers!("zzzzqqqq")).toEqual([]);
      expect(await c.searchDevelopers!("a")).toEqual([]);
    });
  });
}
