import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { createCreemClient, createMockCreemClient, getCreemClient } from "../../src/commerce/creem-client";
import { CreemError } from "../../src/commerce/creem-types";

const fx = (n: string) => JSON.parse(readFileSync(`tests/commerce/fixtures/${n}.json`, "utf8"));
const KEY = "creem_test_FAKE-SECRET-999";

type Call = { url: string; method: string; headers: Record<string, string>; body: any };
function fakeFetch(responses: Array<{ status?: number; body?: unknown; headers?: Record<string, string> }>) {
  const calls: Call[] = [];
  let i = 0;
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, method: init.method ?? "GET", headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(init.body as string) : undefined });
    const r = responses[Math.min(i++, responses.length - 1)];
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200, headers: { "content-type": "application/json", ...(r.headers ?? {}) } });
  }) as unknown as typeof fetch;
  return { f, calls };
}
const noSleep = async () => {};
const mk = (responses: Parameters<typeof fakeFetch>[0]) => {
  const { f, calls } = fakeFetch(responses);
  const sleeps: number[] = [];
  const client = createCreemClient({ fetch: f, baseUrl: "https://test-api.creem.io", sleep: async (ms) => { sleeps.push(ms); } });
  return { client, calls, sleeps };
};

describe("real client requests", () => {
  it("createSandbox: keyless POST /v1/sandboxes with UA, parses fixture", async () => {
    const { client, calls } = mk([{ body: fx("creem-sandboxes") }]);
    const s = await client.createSandbox();
    expect(calls[0].url).toBe("https://test-api.creem.io/v1/sandboxes");
    expect(calls[0].method).toBe("POST");
    expect(calls[0].headers["User-Agent"]).toBe("mergeyard/0.1");
    expect(calls[0].headers["x-api-key"]).toBeUndefined();
    expect(s.storeId).toBe("sto_fixture1");
    expect(s.apiKey).toBe("creem_test_FAKE-KEY-123");
    expect(s.claimUrl).toBe("https://creem.io/claim");
    expect(s.expiresAt).toEqual(new Date("2026-12-10T11:27:13.000Z"));
  });

  it("createProduct PWYW one-time: snake_case body, cents", async () => {
    const { client, calls } = mk([{ body: fx("creem-products") }]);
    const r = await client.createProduct(KEY, { name: "Backer", description: "d", priceCents: 300, currency: "EUR", billing: { type: "onetime", payWhatYouWant: { suggestedCents: 1000 } } });
    expect(r).toEqual({ id: "prod_fixture1" });
    expect(calls[0].url).toBe("https://test-api.creem.io/v1/products");
    expect(calls[0].method).toBe("POST");
    expect(calls[0].headers["x-api-key"]).toBe(KEY);
    expect(calls[0].body).toEqual({ name: "Backer", description: "d", price: 300, currency: "EUR", billing_type: "onetime", pay_what_you_want: true, suggested_price: 1000 });
  });

  it("createProduct recurring: billing_period every-month, no PWYW fields", async () => {
    const { client, calls } = mk([{ body: { id: "prod_2" } }]);
    await client.createProduct(KEY, { name: "Beta Pass", description: "d", priceCents: 800, currency: "EUR", billing: { type: "recurring", period: "every-month" } });
    expect(calls[0].body).toEqual({ name: "Beta Pass", description: "d", price: 800, currency: "EUR", billing_type: "recurring", billing_period: "every-month" });
  });

  it("createProduct rejects prices CREEM would refuse (below 100 cents, suggested below minimum)", async () => {
    const { client, calls } = mk([{ body: { id: "x" } }]);
    await expect(client.createProduct(KEY, { name: "n", description: "d", priceCents: 50, currency: "EUR", billing: { type: "recurring", period: "every-month" } })).rejects.toThrow();
    await expect(client.createProduct(KEY, { name: "n", description: "d", priceCents: 300, currency: "EUR", billing: { type: "onetime", payWhatYouWant: { suggestedCents: 200 } } })).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });

  it("createSplit: dev store key, store type, platform recipient with percent", async () => {
    const { client, calls } = mk([{ body: fx("creem-split-create") }]);
    const r = await client.createSplit(KEY, { devStoreId: "sto_dev1", platformStoreId: "sto_platform1", percent: 10 });
    expect(r).toEqual({ id: "spl_fixture1" });
    expect(calls[0].url).toBe("https://test-api.creem.io/v1/splits");
    expect(calls[0].method).toBe("POST");
    expect(calls[0].headers["x-api-key"]).toBe(KEY);
    expect(calls[0].body).toEqual({ description: "Mergeyard commission", type: "store", type_reference: "sto_dev1", recipients: [{ recipient_type: "store", recipient_reference: "sto_platform1", amount: 10 }] });
  });

  it("createSplit refuses commission outside 5-10 without calling CREEM", async () => {
    const { client, calls } = mk([{ body: fx("creem-split-create") }]);
    for (const percent of [4, 11, 7.5]) await expect(client.createSplit(KEY, { devStoreId: "a", platformStoreId: "b", percent })).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });

  it("listSplits: GET /v1/splits, maps items", async () => {
    const { client, calls } = mk([{ body: fx("creem-splits") }]);
    const r = await client.listSplits(KEY);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].url).toMatch(/^https:\/\/test-api\.creem\.io\/v1\/splits\?/);
    expect(r).toEqual([{ id: "spl_fixture1", typeReference: "sto_dev1" }, { id: "spl_fixture2", typeReference: "prod_fixture1" }]);
  });

  it("listSplits follows next_page", async () => {
    const p1 = { items: [{ id: "a", type_reference: "s" }], pagination: { next_page: 2 } };
    const p2 = { items: [{ id: "b", type_reference: null }], pagination: { next_page: null } };
    const { client, calls } = mk([{ body: p1 }, { body: p2 }]);
    const r = await client.listSplits(KEY);
    expect(r.map((s) => s.id)).toEqual(["a", "b"]);
    expect(calls).toHaveLength(2);
    expect(calls[1].url).toContain("page_number=2");
  });

  it("deleteSplit: DELETE /v1/splits/{id}", async () => {
    const { client, calls } = mk([{ body: fx("creem-split-create") }]);
    await client.deleteSplit(KEY, "spl_fixture1");
    expect(calls[0].method).toBe("DELETE");
    expect(calls[0].url).toBe("https://test-api.creem.io/v1/splits/spl_fixture1");
    expect(calls[0].headers["x-api-key"]).toBe(KEY);
  });

  it("createWebhook: POST /v1/webhooks, returns id and secret", async () => {
    const { client, calls } = mk([{ body: fx("creem-webhooks") }]);
    const r = await client.createWebhook(KEY, { url: "http://localhost:3000/api/webhooks/creem/sto_dev1", events: ["checkout.completed", "subscription.paid"] });
    expect(r).toEqual({ id: "wh_fixture1", secret: "whsec_FAKE-SECRET-789" });
    expect(calls[0].url).toBe("https://test-api.creem.io/v1/webhooks");
    expect(calls[0].body).toEqual({ url: "http://localhost:3000/api/webhooks/creem/sto_dev1", name: "Mergeyard", delivery_mode: "http", events: ["checkout.completed", "subscription.paid"] });
  });

  it("createWebhook without a secret in the response is an error, not an empty secret", async () => {
    const { client } = mk([{ body: { id: "wh_1" } }]);
    await expect(client.createWebhook(KEY, { url: "http://x", events: [] })).rejects.toBeInstanceOf(CreemError);
  });

  it("createCheckout: product_id, success_url, metadata, request_id; returns checkout_url", async () => {
    const { client, calls } = mk([{ body: fx("creem-checkouts") }]);
    const r = await client.createCheckout(KEY, { productId: "prod_fixture1", successUrl: "http://localhost:3000/checkout/success", metadata: { userId: "u1", projectId: "p1", tier: "backer" }, requestId: "req_1" });
    expect(r).toEqual({ id: "ch_fixture1", checkoutUrl: "https://creem.io/test/checkout/prod_fixture1/ch_fixture1" });
    expect(calls[0].url).toBe("https://test-api.creem.io/v1/checkouts");
    expect(calls[0].body).toEqual({ product_id: "prod_fixture1", request_id: "req_1", success_url: "http://localhost:3000/checkout/success", metadata: { userId: "u1", projectId: "p1", tier: "backer" } });
  });

  it("createCheckout omits request_id and custom_price when not given", async () => {
    const { client, calls } = mk([{ body: fx("creem-checkouts") }]);
    await client.createCheckout(KEY, { productId: "p", successUrl: "http://s", metadata: {} });
    expect("request_id" in calls[0].body).toBe(false);
    expect("custom_price" in calls[0].body).toBe(false);
  });

  it("createCheckout sends customPriceCents as custom_price in cents", async () => {
    const { client, calls } = mk([{ body: fx("creem-checkouts") }]);
    await client.createCheckout(KEY, { productId: "p", successUrl: "http://s", metadata: {}, customPriceCents: 2500 });
    expect(calls[0].body.custom_price).toBe(2500);
  });

  it("a response missing checkout_url is an error", async () => {
    const { client } = mk([{ body: { id: "ch_1" } }]);
    await expect(client.createCheckout(KEY, { productId: "p", successUrl: "http://s", metadata: {} })).rejects.toBeInstanceOf(CreemError);
  });
});

describe("errors and retries", () => {
  it("maps the CREEM error body to CreemError", async () => {
    const { client } = mk([{ status: 400, body: fx("creem-error-400") }]);
    const e = await client.createCheckout(KEY, { productId: "p", successUrl: "http://s", metadata: {} }).catch((x) => x);
    expect(e).toBeInstanceOf(CreemError);
    expect(e.status).toBe(400);
    expect(e.code).toBe("Bad Request");
    expect(e.message).toContain("'product_id' field is required");
  });

  it("429 is retried once, honoring Retry-After capped at 5s", async () => {
    const { client, calls, sleeps } = mk([{ status: 429, headers: { "Retry-After": "30" }, body: {} }, { body: fx("creem-sandboxes") }]);
    const s = await client.createSandbox();
    expect(s.storeId).toBe("sto_fixture1");
    expect(calls).toHaveLength(2);
    expect(sleeps).toEqual([5000]);
  });

  it("503 is retried once with the given Retry-After", async () => {
    const { client, calls, sleeps } = mk([{ status: 503, headers: { "Retry-After": "2" } }, { body: fx("creem-sandboxes") }]);
    await client.createSandbox();
    expect(calls).toHaveLength(2);
    expect(sleeps).toEqual([2000]);
  });

  it("only one retry: second 429 surfaces CreemError with retryAfterSeconds", async () => {
    const { client, calls } = mk([{ status: 429, headers: { "Retry-After": "1" } }, { status: 429, headers: { "Retry-After": "7" } }, { body: fx("creem-sandboxes") }]);
    const e = await client.createSandbox().catch((x) => x);
    expect(e).toBeInstanceOf(CreemError);
    expect(e.status).toBe(429);
    expect(e.retryAfterSeconds).toBe(7);
    expect(calls).toHaveLength(2);
  });

  it("400/403/404 are not retried", async () => {
    for (const status of [400, 403, 404]) {
      const { client, calls } = mk([{ status, body: { message: ["no"] } }]);
      await expect(client.listSplits(KEY)).rejects.toBeInstanceOf(CreemError);
      expect(calls).toHaveLength(1);
    }
  });

  it("the api key never appears in an error, even if CREEM echoes it", async () => {
    const { client } = mk([{ status: 403, body: { status: 403, error: "Forbidden", message: [`Invalid API key ${KEY}`] } }]);
    const e = await client.listSplits(KEY).catch((x) => x);
    expect(e).toBeInstanceOf(CreemError);
    expect(JSON.stringify({ m: e.message, c: e.code, s: e.stack?.split("\n")[0] })).not.toContain(KEY);
    expect(e.message).not.toContain("SECRETKEY999");
  });

  it("a network failure does not leak the key", async () => {
    const f = (async () => { throw new Error(`connect failed with x-api-key ${KEY}`); }) as unknown as typeof fetch;
    const client = createCreemClient({ fetch: f, sleep: noSleep });
    const e = await client.listSplits(KEY).catch((x) => x);
    expect(String(e.message)).not.toContain(KEY);
  });

  it("non-JSON error body still yields a CreemError", async () => {
    const f = (async () => new Response("<html>bad gateway</html>", { status: 502 })) as unknown as typeof fetch;
    const client = createCreemClient({ fetch: f, sleep: noSleep });
    const e = await client.listSplits(KEY).catch((x) => x);
    expect(e).toBeInstanceOf(CreemError);
    expect(e.status).toBe(502);
  });
});

describe("mock client and factory", () => {
  const saved = { ...process.env };
  afterEach(() => { process.env = { ...saved }; });

  it("getCreemClient returns the mock under MERGEYARD_MOCK=1 even with a key", () => {
    process.env.MERGEYARD_MOCK = "1";
    process.env.CREEM_PLATFORM_API_KEY = "creem_test_x";
    expect(getCreemClient().mode).toBe("mock");
  });
  it("getCreemClient returns real without a platform key (developer stores are keyless sandboxes)", () => {
    delete process.env.MERGEYARD_MOCK;
    delete process.env.CREEM_PLATFORM_API_KEY;
    expect(getCreemClient().mode).toBe("real");
  });
  it("getCreemClient returns real with key and no mock flag", () => {
    delete process.env.MERGEYARD_MOCK;
    process.env.CREEM_PLATFORM_API_KEY = "creem_test_x";
    expect(getCreemClient().mode).toBe("real");
  });

  it("mock is deterministic and labelled", async () => {
    process.env.APP_URL = "http://localhost:3000";
    const m = createMockCreemClient();
    expect(m.mode).toBe("mock");
    const s1 = await m.createSandbox();
    const s2 = await m.createSandbox();
    expect(s1.storeId).not.toBe(s2.storeId);
    expect(s1.expiresAt.getTime()).toBeGreaterThan(Date.now());
    const p = await m.createProduct(s1.apiKey, { name: "n", description: "d", priceCents: 300, currency: "EUR", billing: { type: "onetime" } });
    expect(p.id).toBe("mock_prod_1");
    const c = await m.createCheckout(s1.apiKey, { productId: p.id, successUrl: "http://s", metadata: { userId: "u1", tier: "backer" } });
    expect(c.checkoutUrl.startsWith("http://localhost:3000/checkout/mock?")).toBe(true);
    expect(c.checkoutUrl).toContain("productId=mock_prod_1");
    expect(new URL(c.checkoutUrl).searchParams.get("metadata_userId")).toBe("u1");
    const wh = await m.createWebhook(s1.apiKey, { url: "http://x", events: [] });
    expect(wh.secret.length).toBeGreaterThan(8);
  });

  it("mock splits: create, list, delete; list is per store key", async () => {
    const m = createMockCreemClient();
    const dev = await m.createSandbox();
    const plat = await m.createSandbox();
    const sp = await m.createSplit(dev.apiKey, { devStoreId: dev.storeId, platformStoreId: plat.storeId, percent: 10 });
    expect(await m.listSplits(dev.apiKey)).toEqual([{ id: sp.id, typeReference: dev.storeId }]);
    expect(await m.listSplits(plat.apiKey)).toEqual([]);
    await m.deleteSplit(dev.apiKey, sp.id);
    expect(await m.listSplits(dev.apiKey)).toEqual([]);
    await expect(m.createSplit(dev.apiKey, { devStoreId: dev.storeId, platformStoreId: plat.storeId, percent: 11 })).rejects.toThrow();
  });

  it("mock enforces the same product price rules as CREEM", async () => {
    const m = createMockCreemClient();
    await expect(m.createProduct("k", { name: "n", description: "d", priceCents: 50, currency: "EUR", billing: { type: "recurring", period: "every-month" } })).rejects.toThrow();
  });
});
