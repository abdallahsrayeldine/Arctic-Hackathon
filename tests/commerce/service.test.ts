import { beforeEach, describe, expect, it, vi } from "vitest";
import { SEED } from "../../src/contracts/seed-ids";
import type { CoreService } from "../../src/contracts/core";
import { createFakeCore } from "../../src/core/fake";
import { encrypt } from "../../src/core/crypto";
import { createCommerceService } from "../../src/commerce/service";
import type { CreemClient, CreemProductInput } from "../../src/commerce/creem-types";

const KEY = "creem_test_SERVICEKEY1";
function fakeCreem(mode: "mock" | "real" = "real", splits: { id: string; typeReference: string | null }[] = [], listFails = false) {
  const products: { key: string; p: CreemProductInput }[] = [];
  const creem: CreemClient = {
    mode,
    async createSandbox() { throw new Error("n/a"); },
    async createProduct(key, p) { products.push({ key, p }); return { id: `prod_${products.length}` }; },
    async createSplit() { throw new Error("n/a"); },
    async listSplits() { if (listFails) throw Object.assign(new Error("down " + KEY), { status: 503 }); return splits; },
    async deleteSplit() {},
    async createWebhook() { throw new Error("n/a"); },
    async createCheckout() { throw new Error("n/a"); },
  };
  return { creem, products };
}

let core: CoreService;
async function giveStore(plan: "free" | "pro" = "free", periodEnd: Date | null = null, splitId: string | null = "split_1") {
  await core.saveDeveloperStore(SEED.developer, { storeId: "sto_1", apiKeyEnc: encrypt(KEY), claimTokenEnc: encrypt("c"), webhookSecretEnc: null, storeExpiresAt: null, splitId, commissionPercent: 10, commissionAcceptedAt: new Date() });
  await core.setDeveloperPlan(SEED.developer, plan, periodEnd);
}
beforeEach(() => { core = createFakeCore(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

describe("openBackerTier", () => {
  it("creates a pay-what-you-want one-time product once, min 300 suggested 1000, no donation wording", async () => {
    await giveStore();
    const { creem, products } = fakeCreem();
    const svc = createCommerceService({ core, creem });
    await svc.openBackerTier(SEED.project);
    await svc.openBackerTier(SEED.project);
    expect(products).toHaveLength(1);
    expect(products[0]!.key).toBe(KEY);
    expect(products[0]!.p).toMatchObject({ priceCents: 300, currency: "EUR", billing: { type: "onetime", payWhatYouWant: { suggestedCents: 1000 } } });
    expect(JSON.stringify(products[0]!.p).toLowerCase()).not.toContain("donat");
    expect(await core.getTier(SEED.project, "backer")).toEqual({ projectId: SEED.project, kind: "backer", creemProductId: "prod_1", priceCents: 300 });
  });
  it("parallel calls create one product", async () => {
    await giveStore();
    const { creem, products } = fakeCreem();
    const svc = createCommerceService({ core, creem });
    await Promise.all([svc.openBackerTier(SEED.project), svc.openBackerTier(SEED.project)]);
    expect(products).toHaveLength(1);
  });
  it("409 store_missing without a store", async () => {
    const { creem } = fakeCreem();
    await expect(createCommerceService({ core, creem }).openBackerTier(SEED.project)).rejects.toMatchObject({ status: 409, code: "store_missing" });
  });
});

describe("openSubscriptionTiers", () => {
  it("free developer: Beta Pass only, 800 monthly", async () => {
    await giveStore("free");
    const { creem, products } = fakeCreem();
    const svc = createCommerceService({ core, creem });
    await svc.openSubscriptionTiers(SEED.project);
    await svc.openSubscriptionTiers(SEED.project);
    expect(products).toHaveLength(1);
    expect(products[0]!.p).toMatchObject({ priceCents: 800, billing: { type: "recurring", period: "every-month" } });
    expect(await core.getTier(SEED.project, "premium")).toBeNull();
  });
  it("pro developer: Beta Pass and Premium 1500", async () => {
    await giveStore("pro", new Date("2027-01-01T00:00:00Z"));
    const { creem } = fakeCreem();
    const svc = createCommerceService({ core, creem, now: () => new Date("2026-12-03T00:00:00Z") });
    await svc.openSubscriptionTiers(SEED.project);
    expect((await core.getTier(SEED.project, "beta"))!.priceCents).toBe(800);
    expect((await core.getTier(SEED.project, "premium"))!.priceCents).toBe(1500);
  });
  it("lapsed pro: no Premium", async () => {
    await giveStore("pro", new Date("2026-11-01T00:00:00Z"));
    const { creem } = fakeCreem();
    await createCommerceService({ core, creem, now: () => new Date("2026-12-03T00:00:00Z") }).openSubscriptionTiers(SEED.project);
    expect(await core.getTier(SEED.project, "beta")).not.toBeNull();
    expect(await core.getTier(SEED.project, "premium")).toBeNull();
  });
  it("Premium appears on a later call once the developer upgrades", async () => {
    await giveStore("free");
    const { creem } = fakeCreem();
    const svc = createCommerceService({ core, creem });
    await svc.openSubscriptionTiers(SEED.project);
    await core.setDeveloperPlan(SEED.developer, "pro", null);
    await svc.openSubscriptionTiers(SEED.project);
    expect(await core.getTier(SEED.project, "premium")).not.toBeNull();
  });
});

describe("isSplitHealthy", () => {
  it("false without a split id", async () => {
    await giveStore("free", null, null);
    expect(await createCommerceService({ core, creem: fakeCreem("mock").creem }).isSplitHealthy(SEED.developer)).toBe(false);
  });
  it("mock mode: true when a split id exists", async () => {
    await giveStore();
    expect(await createCommerceService({ core, creem: fakeCreem("mock").creem }).isSplitHealthy(SEED.developer)).toBe(true);
  });
  it("real mode: true only when CREEM lists the split", async () => {
    await giveStore();
    expect(await createCommerceService({ core, creem: fakeCreem("real", [{ id: "split_1", typeReference: "sto_1" }]).creem }).isSplitHealthy(SEED.developer)).toBe(true);
    expect(await createCommerceService({ core, creem: fakeCreem("real", [{ id: "other", typeReference: null }]).creem }).isSplitHealthy(SEED.developer)).toBe(false);
  });
  it("CREEM error: healthy, with a warning that holds no key", async () => {
    await giveStore();
    expect(await createCommerceService({ core, creem: fakeCreem("real", [], true).creem }).isSplitHealthy(SEED.developer)).toBe(true);
    const logged = JSON.stringify((console.warn as unknown as { mock: { calls: unknown[] } }).mock.calls);
    expect(logged).toContain("503");
    expect(logged).not.toContain(KEY);
  });
  it("unknown developer: false", async () => {
    expect(await createCommerceService({ core, creem: fakeCreem().creem }).isSplitHealthy("nope")).toBe(false);
  });
});
