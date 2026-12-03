import { beforeEach, describe, expect, it, vi } from "vitest";
import { SEED } from "../../src/contracts/seed-ids";
import { createDeveloperWebhookHandler, createPlatformWebhookHandler } from "../../src/commerce/webhooks";
import type { CommerceService } from "../../src/contracts/commerce";
import { DEV_STORE, NOW, WEBHOOK_SECRET, fixture, makeTestCore, newSales, sign } from "./helpers";
import type { TestCore } from "./helpers";

const PLATFORM_SECRET = "whsec_platform";
const LISTEN_SECRET = "whsec_listen_session";

let t: TestCore;
let opened: string[];
const commerce = (): CommerceService => ({
  async openBackerTier() {}, async isSplitHealthy() { return true; },
  async openSubscriptionTiers(id) { opened.push(id); },
});
const deps = () => ({
  core: t.core, commerce: commerce(), now: () => NOW,
  env: { CREEM_PLATFORM_WEBHOOK_SECRET: PLATFORM_SECRET, CREEM_LISTEN_WEBHOOK_SECRET: LISTEN_SECRET },
  decryptSecret: (blob: string) => (blob === "enc:secret" ? WEBHOOK_SECRET : (() => { throw new Error("bad blob"); })()),
});
const devHandler = () => createDeveloperWebhookHandler(deps);
const platHandler = () => createPlatformWebhookHandler(deps);

const post = (raw: string, secret: string | null) =>
  new Request("http://localhost/webhook", { method: "POST", body: raw, headers: secret === null ? {} : { "creem-signature": sign(raw, secret) } });
const ctx = (storeId = DEV_STORE) => ({ params: Promise.resolve({ storeId }) });
const body = async (r: Response) => (await r.json()) as any;

beforeEach(() => { t = makeTestCore(); opened = []; });

describe("developer store route", () => {
  it("rejects a tampered body with 401 and grants nothing", async () => {
    const raw = JSON.stringify(fixture("checkout-completed-backer"));
    const req = new Request("http://localhost/w", { method: "POST", body: raw.replace("1250", "9999"), headers: { "creem-signature": sign(raw, WEBHOOK_SECRET) } });
    const res = await devHandler()(req, ctx());
    expect(res.status).toBe(401);
    expect((await body(res)).ok).toBe(false);
    expect(t.calls.grants).toHaveLength(0);
  });

  it("rejects a missing signature and a signature made with a foreign secret", async () => {
    const raw = JSON.stringify(fixture("checkout-completed-backer"));
    expect((await devHandler()(post(raw, null), ctx())).status).toBe(401);
    expect((await devHandler()(post(raw, "whsec_foreign"), ctx())).status).toBe(401);
    expect(t.calls.grants).toHaveLength(0);
  });

  it("accepts a correctly signed fixture: 200 processed, access granted", async () => {
    const raw = JSON.stringify(fixture("checkout-completed-backer"));
    const res = await devHandler()(post(raw, WEBHOOK_SECRET), ctx());
    expect(res.status).toBe(200);
    expect((await body(res)).data).toEqual({ status: "processed" });
    expect(await t.core.hasAccess(SEED.users.supporter, SEED.project, "stable")).toBe(true);
  });

  it("rejects the `creem listen` secret for a store that has its own secret (accepted only without one: a3-002)", async () => {
    const raw = JSON.stringify(fixture("checkout-completed-backer"));
    expect((await devHandler()(post(raw, LISTEN_SECRET), ctx())).status).toBe(401);
  });

  it("the same delivery twice: 200 duplicate, one grant", async () => {
    const raw = JSON.stringify(fixture("checkout-completed-backer"));
    await devHandler()(post(raw, WEBHOOK_SECRET), ctx());
    const res = await devHandler()(post(raw, WEBHOOK_SECRET), ctx());
    expect(res.status).toBe(200);
    expect((await body(res)).data.status).toBe("duplicate");
    expect(t.calls.grants).toHaveLength(1);
    expect(newSales(t)).toHaveLength(1);
  });

  it("unknown store id: 404 with no detail", async () => {
    const raw = JSON.stringify(fixture("checkout-completed-backer"));
    const res = await devHandler()(post(raw, WEBHOOK_SECRET), ctx("sto_nope"));
    expect(res.status).toBe(404);
    expect(JSON.stringify(await body(res))).not.toContain("sto_nope");
  });

  it("a signed but untrusted event is answered 200 ignored (no retry storm)", async () => {
    const e = fixture("checkout-completed-backer");
    e.object.metadata.projectId = "p_unknown";
    const res = await devHandler()(post(JSON.stringify(e), WEBHOOK_SECRET), ctx());
    expect(res.status).toBe(200);
    expect((await body(res)).data.status).toBe("ignored");
  });

  it("signed non-JSON gets 400", async () => {
    expect((await devHandler()(post("not json", WEBHOOK_SECRET), ctx())).status).toBe(400);
  });

  it("a handler throw answers 500, then the retry of the same delivery is processed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const raw = JSON.stringify(fixture("checkout-completed-backer"));
    t.failGrantOnce();
    const first = await devHandler()(post(raw, WEBHOOK_SECRET), ctx());
    expect(first.status).toBe(500);
    const retry = await devHandler()(post(raw, WEBHOOK_SECRET), ctx());
    expect(retry.status).toBe(200);
    expect((await body(retry)).data.status).toBe("processed");
    expect(await t.core.hasAccess(SEED.users.supporter, SEED.project, "stable")).toBe(true);
  });

  it("responses never contain secrets or stored ciphertext", async () => {
    const raw = JSON.stringify(fixture("checkout-completed-backer"));
    for (const res of [await devHandler()(post(raw, WEBHOOK_SECRET), ctx()), await devHandler()(post(raw, "x"), ctx())]) {
      const text = JSON.stringify(await body(res));
      for (const s of [WEBHOOK_SECRET, LISTEN_SECRET, PLATFORM_SECRET, "enc:secret", "enc:key"]) expect(text).not.toContain(s);
    }
  });
});

describe("platform route", () => {
  it("401 on tampered body, 200 and Pro plan on a signed subscription.paid", async () => {
    const raw = JSON.stringify(fixture("platform-subscription-paid-pro"));
    const bad = new Request("http://localhost/w", { method: "POST", body: raw + " ", headers: { "creem-signature": sign(raw, PLATFORM_SECRET) } });
    expect((await platHandler()(bad)).status).toBe(401);
    expect((await t.core.getDeveloper(SEED.developer))?.plan).toBe("free");
    const res = await platHandler()(post(raw, PLATFORM_SECRET));
    expect(res.status).toBe(200);
    expect((await t.core.getDeveloper(SEED.developer))?.plan).toBe("pro");
  });

  it("the developer-store secret does not authenticate platform events", async () => {
    const raw = JSON.stringify(fixture("platform-subscription-paid-pro"));
    expect((await platHandler()(post(raw, WEBHOOK_SECRET))).status).toBe(401);
  });

  it("with no platform secret configured every platform event is refused", async () => {
    const h = createPlatformWebhookHandler(() => ({ ...deps(), env: {} }));
    const raw = JSON.stringify(fixture("platform-subscription-paid-pro"));
    expect((await h(post(raw, ""))).status).toBe(401);
  });

  it("Pro upgrade opens subscription tiers only for projects that already have a Beta Pass", async () => {
    await t.core.setTier({ projectId: SEED.project, kind: "beta", creemProductId: "prod_beta_test", priceCents: 800 });
    const raw = JSON.stringify(fixture("platform-subscription-paid-pro"));
    expect((await platHandler()(post(raw, PLATFORM_SECRET))).status).toBe(200);
    expect(opened).toEqual([SEED.project]);
  });

  it("no beta tier yet: nothing opened", async () => {
    t = makeTestCore({ openTiers: false });
    await platHandler()(post(JSON.stringify(fixture("platform-subscription-paid-pro")), PLATFORM_SECRET));
    expect(opened).toEqual([]);
  });

  it("canceled keeps Pro until the period end; expired goes back to free", async () => {
    await platHandler()(post(JSON.stringify(fixture("platform-subscription-paid-pro")), PLATFORM_SECRET));
    const canceled = { ...fixture("platform-subscription-paid-pro"), id: "evt_plat_canceled_1", eventType: "subscription.canceled" };
    await platHandler()(post(JSON.stringify(canceled), PLATFORM_SECRET));
    const d = await t.core.getDeveloper(SEED.developer);
    expect(d?.plan).toBe("pro");
    expect(d?.planPeriodEnd).toEqual(new Date("2030-01-03T10:00:00.000Z"));
    await platHandler()(post(JSON.stringify(fixture("platform-subscription-expired-pro")), PLATFORM_SECRET));
    expect((await t.core.getDeveloper(SEED.developer))?.plan).toBe("free");
  });

  it("a failure while opening tiers answers 500 and the retry completes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await t.core.setTier({ projectId: SEED.project, kind: "beta", creemProductId: "prod_beta_test", priceCents: 800 });
    let fail = true;
    const h = createPlatformWebhookHandler(() => ({ ...deps(), commerce: { ...commerce(), async openSubscriptionTiers(id) { if (fail) { fail = false; throw new Error("creem down"); } opened.push(id); } } }));
    const raw = JSON.stringify(fixture("platform-subscription-paid-pro"));
    expect((await h(post(raw, PLATFORM_SECRET))).status).toBe(500);
    expect((await h(post(raw, PLATFORM_SECRET))).status).toBe(200);
    expect(opened).toEqual([SEED.project]);
  });
});
