import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { SEED } from "../../src/contracts/seed-ids";
import { LIMITS } from "../../src/contracts/rules";
import { GET as meGET } from "../../src/app/api/me/route";
import { encrypt } from "../../src/core/crypto";
import { CLAIM_URL, effectivePlan, getDashboard } from "../../src/core/services/dashboard";
import { closeDb, freshDb } from "./helpers";

let db: PrismaClient;
beforeEach(async () => {
  db = await freshDb();
  (globalThis as unknown as { __prisma?: PrismaClient }).__prisma = db; // the route's getPrisma() uses the test database
});
afterAll(async () => {
  delete (globalThis as unknown as { __prisma?: PrismaClient }).__prisma;
  await closeDb();
});

const me = (uid?: string) => meGET(new Request("http://x/api/me", { headers: uid ? { "x-user-id": uid } : {} }), {});
const dash = async (id: string = SEED.developer, now?: Date) => (await getDashboard(db, id, now))!;
const patchDev = (data: Record<string, unknown>) => db.developer.update({ where: { id: SEED.developer }, data });
const sale = (eventId: string, projectId: string, createdAt: Date, extra: Record<string, unknown> = {}) =>
  db.sale.create({ data: { eventId, userId: SEED.users.supporter, projectId, tier: "backer", amountCents: 1000, commissionCents: 100, splitStatus: "split", createdAt, ...extra } });

async function secondDeveloper() {
  await db.user.create({ data: { id: "u_dev2", name: "Other", role: "developer" } });
  const d = await db.developer.create({ data: { id: "d_dev2", userId: "u_dev2" } });
  const p = await db.project.create({ data: { id: "p_other", developerId: d.id, communityId: SEED.communities.modding, name: "Other game" } });
  return { d, p };
}

describe("GET /api/me access", () => {
  it("401 without a persona; 403 for member and supporter", async () => {
    expect((await me()).status).toBe(401);
    for (const uid of [SEED.users.member, SEED.users.supporter]) {
      const r = await me(uid);
      expect(r.status).toBe(403);
      const body = await r.json();
      expect(body).toMatchObject({ ok: false, error: { code: "not_developer" } });
      expect(JSON.stringify(body)).not.toContain(SEED.developer);
    }
  });

  it("returns the envelope with the developer's own dashboard", async () => {
    const r = await me(SEED.users.developer);
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.ok).toBe(true);
    expect(body.data.developer).toMatchObject({ id: SEED.developer, plan: "free", hasStore: false, splitStatus: "missing", claimToken: null, claimUrl: null });
    expect(body.data.usage.research).toEqual([0, LIMITS.free.research]);
  });

  it("a developer sees only their own sales, never another developer's", async () => {
    const { d, p } = await secondDeveloper();
    await sale("e_mine", SEED.project, new Date("2026-01-02T00:00:00Z"));
    await sale("e_theirs", p.id, new Date("2026-01-03T00:00:00Z"), { amountCents: 777 });

    const mine = await (await me(SEED.users.developer)).json();
    expect(mine.data.sales).toHaveLength(1);
    expect(mine.data.sales[0].projectId).toBe(SEED.project);
    expect(JSON.stringify(mine)).not.toContain(d.id);
    expect(JSON.stringify(mine)).not.toContain("777");

    const theirs = await dash(d.id);
    expect(theirs.developer.id).toBe(d.id);
    expect(theirs.sales.map((s) => s.projectId)).toEqual([p.id]);
  });

  it("unknown developer id gives null", async () => {
    expect(await getDashboard(db, "d_nobody")).toBeNull();
  });
});

describe("secrets", () => {
  it("never exposes any *Enc value or key, only the decrypted claim token", async () => {
    const api = encrypt("sk_test_super_secret_key");
    const hook = encrypt("whsec_super_secret");
    const claim = encrypt("claim_tok_123");
    await patchDev({ storeId: "store_1", apiKeyEnc: api, webhookSecretEnc: hook, claimTokenEnc: claim, splitId: "split_1" });
    const text = await (await me(SEED.users.developer)).text();
    for (const leak of ["apiKeyEnc", "webhookSecretEnc", "claimTokenEnc", api, hook, claim, "sk_test_super_secret_key", "whsec_super_secret"]) {
      expect(text).not.toContain(leak);
    }
    expect(JSON.parse(text).data.developer.claimToken).toBe("claim_tok_123");
  });

  it("claimToken is only returned after an encrypted token is saved; claimUrl follows it", async () => {
    expect((await dash()).developer).toMatchObject({ claimToken: null, claimUrl: null });
    await patchDev({ storeId: "store_1" }); // store without a claim token (already claimed or no sandbox)
    expect((await dash()).developer).toMatchObject({ hasStore: true, claimToken: null, claimUrl: null });
    await patchDev({ claimTokenEnc: encrypt("claim_tok_abc") });
    expect((await dash()).developer).toMatchObject({ claimToken: "claim_tok_abc", claimUrl: CLAIM_URL });
  });

  it("claimToken is null, not an error, when the stored value cannot be decrypted", async () => {
    await patchDev({ storeId: "store_1", claimTokenEnc: "garbage" });
    expect((await dash()).developer.claimToken).toBeNull();
    const tampered = encrypt("x").split(".");
    tampered[2] = Buffer.from("tampered!").toString("base64");
    await patchDev({ claimTokenEnc: tampered.join(".") });
    expect((await dash()).developer.claimToken).toBeNull();
  });

  it("another developer's token is not visible on my dashboard", async () => {
    const { d } = await secondDeveloper();
    await db.developer.update({ where: { id: d.id }, data: { storeId: "store_2", claimTokenEnc: encrypt("other_claim") } });
    const text = await (await me(SEED.users.developer)).text();
    expect(text).not.toContain("other_claim");
  });
});

describe("splitStatus", () => {
  it("missing without a store, calculated with a store but no split, split with a split", async () => {
    expect((await dash()).developer.splitStatus).toBe("missing");
    await patchDev({ storeId: "store_1", commissionPercent: 8 });
    expect((await dash()).developer).toMatchObject({ hasStore: true, commissionPercent: 8, splitStatus: "calculated" });
    await patchDev({ splitId: "split_1" });
    expect((await dash()).developer.splitStatus).toBe("split");
  });
});

describe("usage and plan", () => {
  const now = new Date("2026-06-15T12:00:00Z");

  it("reports used and limit per counter", async () => {
    await patchDev({ researchUsed: 3, agentTestsUsed: 1, sandboxMinutesUsed: 12, quotaPeriodStart: new Date("2026-06-02T00:00:00Z") });
    expect((await dash(SEED.developer, now)).usage).toEqual({ research: [3, 5], agentTest: [1, 1], sandboxMinutes: [12, 30] });
  });

  it("active Pro shows Pro limits; open-ended Pro too", async () => {
    await patchDev({ plan: "pro", planPeriodEnd: new Date("2026-07-01T00:00:00Z"), researchUsed: 40, quotaPeriodStart: new Date("2026-06-01T00:00:00Z") });
    let v = await dash(SEED.developer, now);
    expect(v.developer.plan).toBe("pro");
    expect(v.usage.research).toEqual([40, LIMITS.pro.research]);
    await patchDev({ planPeriodEnd: null });
    v = await dash(SEED.developer, now);
    expect(v.developer.plan).toBe("pro");
  });

  it("lapsed Pro shows Free limits", async () => {
    await patchDev({ plan: "pro", planPeriodEnd: new Date("2026-06-10T00:00:00Z"), researchUsed: 4, quotaPeriodStart: new Date("2026-06-01T00:00:00Z") });
    const v = await dash(SEED.developer, now);
    expect(v.developer.plan).toBe("free");
    expect(v.usage).toEqual({ research: [4, LIMITS.free.research], agentTest: [0, LIMITS.free.agentTest], sandboxMinutes: [0, LIMITS.free.sandboxMinutes] });
    expect(effectivePlan({ plan: "pro", planPeriodEnd: new Date(now.getTime() - 1) }, now)).toBe("free");
    expect(effectivePlan({ plan: "free", planPeriodEnd: new Date(now.getTime() + 1e9) }, now)).toBe("free");
  });

  it("counters from an earlier UTC month read as 0", async () => {
    await patchDev({ researchUsed: 5, agentTestsUsed: 1, sandboxMinutesUsed: 30, quotaPeriodStart: new Date("2026-05-31T23:59:59Z") });
    expect((await dash(SEED.developer, now)).usage).toEqual({ research: [0, 5], agentTest: [0, 1], sandboxMinutes: [0, 30] });
    await patchDev({ quotaPeriodStart: new Date("2026-06-01T00:00:00Z") });
    expect((await dash(SEED.developer, now)).usage.research).toEqual([5, 5]);
  });
});

describe("sales", () => {
  it("lists newest first with ISO dates and keeps reversed sales", async () => {
    await sale("e1", SEED.project, new Date("2026-03-01T10:00:00Z"));
    await sale("e2", SEED.project, new Date("2026-03-03T10:00:00Z"), { tier: "beta", amountCents: 800, commissionCents: 80, splitStatus: "reversed" });
    await sale("e3", SEED.project, new Date("2026-03-02T10:00:00Z"), { splitStatus: "calculated" });
    const { sales } = await dash();
    expect(sales.map((s) => s.createdAt)).toEqual(["2026-03-03T10:00:00.000Z", "2026-03-02T10:00:00.000Z", "2026-03-01T10:00:00.000Z"]);
    expect(sales[0]).toEqual({ projectId: SEED.project, tier: "beta", amountCents: 800, commissionCents: 80, splitStatus: "reversed", createdAt: "2026-03-03T10:00:00.000Z" });
    expect(sales.map((s) => s.splitStatus)).toEqual(["reversed", "calculated", "split"]);
    expect(Object.keys(sales[0]!).sort()).toEqual(["amountCents", "commissionCents", "createdAt", "projectId", "splitStatus", "tier"]);
  });
});
