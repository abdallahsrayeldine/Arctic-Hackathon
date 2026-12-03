import { beforeEach, describe, expect, it } from "vitest";
import { SEED } from "../../src/contracts/seed-ids";
import type { CoreService } from "../../src/contracts/core";
import { createFakeCore } from "../../src/core/fake";
import { encrypt } from "../../src/core/crypto";
import { createCheckoutHandler, createProCheckoutHandler, createTiersHandler } from "../../src/commerce/checkout";
import { createCommerceService } from "../../src/commerce/service";
import { createMockCreemClient } from "../../src/commerce/creem-client";
import { resetPlatformCache, usablePlatformKey } from "../../src/commerce/platform";
import type { CreemCheckoutInput, CreemClient } from "../../src/commerce/creem-types";

const KEY = "creem_test_CHECKOUTKEY1";
const PLATFORM = "creem_test_PLATFORMKEY1";
const APP = "http://localhost:3000";

function fakeCreem(mode: "mock" | "real" = "real") {
  const checkouts: { key: string; c: CreemCheckoutInput }[] = [];
  const products: { key: string; name: string }[] = [];
  const creem: CreemClient = {
    mode,
    async createSandbox() { throw new Error("n/a"); },
    async createProduct(key, p) { products.push({ key, name: p.name }); return { id: `prod_${products.length}` }; },
    async createSplit() { throw new Error("n/a"); },
    async listSplits() { return []; },
    async deleteSplit() {},
    async createWebhook() { throw new Error("n/a"); },
    async createCheckout(key, c) { checkouts.push({ key, c }); return { id: "co_1", checkoutUrl: "https://checkout.example/co_1" }; },
  };
  return { creem, checkouts, products };
}

let core: CoreService;
async function setup(plan: "free" | "pro" = "free", periodEnd: Date | null = null) {
  await core.saveDeveloperStore(SEED.developer, { storeId: "sto_1", apiKeyEnc: encrypt(KEY), claimTokenEnc: encrypt("c"), webhookSecretEnc: null, storeExpiresAt: null, splitId: "split_1", commissionPercent: 10, commissionAcceptedAt: new Date() });
  await core.setDeveloperPlan(SEED.developer, plan, periodEnd);
}
const post = (body: unknown, uid: string | null = SEED.users.supporter) =>
  new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json", ...(uid ? { "x-user-id": uid } : {}) }, body: JSON.stringify(body) });
const json = async (r: Response) => (await r.json()) as any;
const noSecrets = (text: string) => { expect(text).not.toContain(KEY); expect(text).not.toContain(PLATFORM); expect(text.toLowerCase()).not.toMatch(/apikey|api_key|secret/); };

beforeEach(() => { core = createFakeCore(); resetPlatformCache(); });

describe("POST /api/checkout", () => {
  const handler = (creem: CreemClient) => createCheckoutHandler(() => ({ core, creem, appUrl: APP, requestId: () => "req-1" }));
  it("uses the stored product and server-side metadata, ignoring a client price", async () => {
    await setup();
    await core.setTier({ projectId: SEED.project, kind: "backer", creemProductId: "prod_backer", priceCents: 300 });
    const { creem, checkouts } = fakeCreem();
    const res = await handler(creem)(post({ projectId: SEED.project, tier: "backer", priceCents: 1, productId: "evil", userId: "u_other" }), undefined);
    const body = await json(res);
    expect(res.status).toBe(200);
    expect(body).toEqual({ ok: true, data: { checkoutUrl: "https://checkout.example/co_1" } });
    expect(checkouts).toHaveLength(1);
    expect(checkouts[0]!.key).toBe(KEY);
    expect(checkouts[0]!.c).toEqual({
      productId: "prod_backer",
      successUrl: `${APP}/checkout/success?projectId=${SEED.project}&tier=backer`,
      metadata: { userId: SEED.users.supporter, projectId: SEED.project, tier: "backer" },
      requestId: "req-1",
    });
    noSecrets(JSON.stringify(body));
  });
  it("401 without a persona", async () => {
    const { creem } = fakeCreem();
    expect((await handler(creem)(post({ projectId: SEED.project, tier: "backer" }, null), undefined)).status).toBe(401);
  });
  it("404 unknown project, 400 bad body", async () => {
    const { creem } = fakeCreem();
    expect((await handler(creem)(post({ projectId: "nope", tier: "backer" }), undefined)).status).toBe(404);
    expect((await handler(creem)(post({ projectId: SEED.project, tier: "gold" }), undefined)).status).toBe(400);
  });
  it("409 tier_closed when the tier is not open", async () => {
    await setup();
    const { creem, checkouts } = fakeCreem();
    const res = await handler(creem)(post({ projectId: SEED.project, tier: "beta" }), undefined);
    expect(res.status).toBe(409);
    expect((await json(res)).error.code).toBe("tier_closed");
    expect(checkouts).toHaveLength(0);
  });
  it("403 premium_requires_pro for a Free developer, even if a premium tier row exists", async () => {
    await setup("free");
    await core.setTier({ projectId: SEED.project, kind: "premium", creemProductId: "prod_p", priceCents: 1500 });
    const { creem, checkouts } = fakeCreem();
    const res = await handler(creem)(post({ projectId: SEED.project, tier: "premium" }), undefined);
    expect(res.status).toBe(403);
    expect((await json(res)).error.code).toBe("premium_requires_pro");
    expect(checkouts).toHaveLength(0);
  });
  it("premium checkout works for a Pro developer", async () => {
    await setup("pro", null);
    await core.setTier({ projectId: SEED.project, kind: "premium", creemProductId: "prod_p", priceCents: 1500 });
    const { creem, checkouts } = fakeCreem();
    expect((await handler(creem)(post({ projectId: SEED.project, tier: "premium" }), undefined)).status).toBe(200);
    expect(checkouts[0]!.c.productId).toBe("prod_p");
  });
});

describe("POST /api/checkout pay what you want (issue #19 item 1)", () => {
  const handler = (creem: CreemClient) => createCheckoutHandler(() => ({ core, creem, appUrl: APP, requestId: () => "req-1" }));
  it("passes the Backer amountCents to CREEM as the custom price", async () => {
    await setup();
    await core.setTier({ projectId: SEED.project, kind: "backer", creemProductId: "prod_backer", priceCents: 300 });
    const { creem, checkouts } = fakeCreem();
    expect((await handler(creem)(post({ projectId: SEED.project, tier: "backer", amountCents: 2500 }), undefined)).status).toBe(200);
    expect(checkouts[0]!.c.customPriceCents).toBe(2500);
  });
  it("rejects a Backer amount below the 300 cent minimum and creates no checkout", async () => {
    await setup();
    await core.setTier({ projectId: SEED.project, kind: "backer", creemProductId: "prod_backer", priceCents: 300 });
    const { creem, checkouts } = fakeCreem();
    expect((await handler(creem)(post({ projectId: SEED.project, tier: "backer", amountCents: 299 }), undefined)).status).toBe(400);
    expect(checkouts).toHaveLength(0);
  });
  it("ignores amountCents for fixed-price tiers", async () => {
    await setup("pro", null);
    await core.setTier({ projectId: SEED.project, kind: "beta", creemProductId: "prod_beta", priceCents: 800 });
    const { creem, checkouts } = fakeCreem();
    expect((await handler(creem)(post({ projectId: SEED.project, tier: "beta", amountCents: 100000 }), undefined)).status).toBe(200);
    expect(checkouts[0]!.c.customPriceCents).toBeUndefined();
  });
});

describe("POST /api/developers/pro/checkout", () => {
  const handler = (creem: CreemClient, env: Record<string, string | undefined>) =>
    createProCheckoutHandler(() => ({ core, creem, appUrl: APP, env, requestId: () => "req-2" }));
  const dev = () => post({}, SEED.users.developer);

  it("sells Pro in the platform store with developerId metadata and creates the product once", async () => {
    const { creem, checkouts, products } = fakeCreem();
    const h = handler(creem, { CREEM_PLATFORM_API_KEY: PLATFORM });
    const res = await h(dev(), undefined);
    const body = await json(res);
    expect(body).toEqual({ ok: true, data: { checkoutUrl: "https://checkout.example/co_1" } });
    await h(dev(), undefined);
    expect(products).toEqual([{ key: PLATFORM, name: "Mergeyard Pro" }]);
    expect(checkouts[0]!.key).toBe(PLATFORM);
    expect(checkouts[0]!.c).toEqual({ productId: "prod_1", successUrl: `${APP}/checkout/success?pro=1`, metadata: { developerId: SEED.developer }, requestId: "req-2" });
    noSecrets(JSON.stringify(body));
  });
  it("uses CREEM_PLATFORM_PRO_PRODUCT_ID when set, without creating a product", async () => {
    const { creem, checkouts, products } = fakeCreem();
    await handler(creem, { CREEM_PLATFORM_API_KEY: PLATFORM, CREEM_PLATFORM_PRO_PRODUCT_ID: "prod_pro_cfg" })(dev(), undefined);
    expect(products).toHaveLength(0);
    expect(checkouts[0]!.c.productId).toBe("prod_pro_cfg");
  });
  it("live-format platform key is unusable: 503 platform_store_unavailable and the key goes nowhere", async () => {
    const live = "creem_LIVEKEY123";
    expect(usablePlatformKey({ CREEM_PLATFORM_API_KEY: live })).toBeNull();
    expect(usablePlatformKey({ CREEM_PLATFORM_API_KEY: "creem_test_ok" })).toBe("creem_test_ok");
    expect(usablePlatformKey({})).toBeNull();
    const { creem, checkouts, products } = fakeCreem();
    const res = await handler(creem, { CREEM_PLATFORM_API_KEY: live })(dev(), undefined);
    expect(res.status).toBe(503);
    const text = JSON.stringify(await json(res));
    expect(text).toContain("platform_store_unavailable");
    expect(text).not.toContain(live);
    expect(checkouts).toHaveLength(0);
    expect(products).toHaveLength(0);
  });
  it("mock mode returns a mock checkout URL", async () => {
    const res = await handler(createMockCreemClient(), {})(dev(), undefined);
    const body = await json(res);
    expect(body.data.checkoutUrl).toContain("/checkout/mock?");
    expect(body.data.checkoutUrl).toContain("metadata_developerId=" + SEED.developer);
  });
  it("403 for a non-developer, 401 without persona", async () => {
    const { creem } = fakeCreem();
    expect((await handler(creem, { CREEM_PLATFORM_API_KEY: PLATFORM })(post({}, SEED.users.member), undefined)).status).toBe(403);
    expect((await handler(creem, { CREEM_PLATFORM_API_KEY: PLATFORM })(post({}, null), undefined)).status).toBe(401);
  });
});

describe("POST /api/projects/[id]/tiers", () => {
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
  it("opens the Backer tier for the owner and lists tiers without secrets", async () => {
    await setup();
    const { creem } = fakeCreem();
    const h = createTiersHandler(() => ({ core, commerce: createCommerceService({ core, creem }) }));
    const res = await h(post({}, SEED.users.developer), ctx(SEED.project));
    const body = await json(res);
    expect(body).toEqual({ ok: true, data: { tiers: [{ kind: "backer", priceCents: 300 }] } });
    noSecrets(JSON.stringify(body));
  });
  it("403 for another developer's project", async () => {
    await setup();
    const { creem } = fakeCreem();
    const calls: string[] = [];
    const commerce = createCommerceService({ core, creem });
    const h = createTiersHandler(() => ({ core, commerce: { ...commerce, async openBackerTier(id) { calls.push(id); } } }));
    // Make the project belong to someone else.
    const real = core.getProject.bind(core);
    core.getProject = async (id) => { const p = await real(id); return p && { ...p, developerId: "d_other" }; };
    const res = await h(post({}, SEED.users.developer), ctx(SEED.project));
    expect(res.status).toBe(403);
    expect(calls).toHaveLength(0);
  });
  it("403 for a non-developer, 404 for unknown project", async () => {
    const { creem } = fakeCreem();
    const h = createTiersHandler(() => ({ core, commerce: createCommerceService({ core, creem }) }));
    expect((await h(post({}, SEED.users.member), ctx(SEED.project))).status).toBe(403);
    expect((await h(post({}, SEED.users.developer), ctx("nope"))).status).toBe(404);
  });
});
