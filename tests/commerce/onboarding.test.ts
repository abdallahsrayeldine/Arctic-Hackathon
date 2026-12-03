import { beforeEach, describe, expect, it, vi } from "vitest";
import { SEED } from "../../src/contracts/seed-ids";
import type { CoreService } from "../../src/contracts/core";
import { createFakeCore } from "../../src/core/fake";
import { decrypt } from "../../src/core/crypto";
import { CLAIM_URL, createStoreHandler, onboardDeveloperStore, type OnboardingDeps } from "../../src/commerce/onboarding";
import type { CreemClient } from "../../src/commerce/creem-types";

const API_KEY = "creem_test_SECRETKEY123";
const CLAIM = "claim_tok_abc";
const HOOK_SECRET = "whsec_SECRET456";

function fakeCreem(opts: { splitFails?: boolean; webhookFails?: boolean } = {}) {
  const calls = { sandbox: 0, split: [] as unknown[], deleted: [] as string[], webhook: [] as { url: string; events: string[] }[] };
  let n = 0;
  const creem: CreemClient = {
    mode: "mock",
    async createSandbox() { calls.sandbox++; return { apiKey: API_KEY, storeId: `sto_${++n}`, claimToken: CLAIM, claimUrl: CLAIM_URL, expiresAt: new Date("2026-12-10T00:00:00Z") }; },
    async createProduct() { return { id: "prod_1" }; },
    async createSplit(_k, s) { if (opts.splitFails) throw new Error("boom"); calls.split.push(s); return { id: `split_${calls.split.length}` }; },
    async listSplits() { return []; },
    async deleteSplit(_k, id) { calls.deleted.push(id); },
    async createWebhook(_k, w) { if (opts.webhookFails) throw new Error("nope"); calls.webhook.push(w); return { id: "wh_1", secret: HOOK_SECRET }; },
    async createCheckout() { return { id: "co_1", checkoutUrl: "https://x" }; },
  };
  return { creem, calls };
}

let core: CoreService;
const deps = (creem: CreemClient, platformStoreId: string | null = "sto_platform"): OnboardingDeps => ({ core, creem, platformStoreId, appUrl: "http://localhost:3000", now: () => new Date("2026-12-03T12:00:00Z") });
const input = { commissionPercent: 10, consent: true };

beforeEach(() => { core = createFakeCore(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

describe("onboardDeveloperStore", () => {
  it("creates store, split and webhook; stores only encrypted secrets", async () => {
    const { creem, calls } = fakeCreem();
    const res = await onboardDeveloperStore(deps(creem), SEED.developer, input);
    expect(res).toEqual({ splitStatus: "split", claimUrl: CLAIM_URL, claimToken: CLAIM });
    expect(calls.split).toEqual([{ devStoreId: "sto_1", platformStoreId: "sto_platform", percent: 10 }]);
    expect(calls.webhook[0]!.url).toBe("http://localhost:3000/api/webhooks/creem/sto_1");
    expect(calls.webhook[0]!.events).toContain("refund.created");
    const d = (await core.getDeveloper(SEED.developer))!;
    expect(d.storeId).toBe("sto_1");
    expect(d.splitId).toBe("split_1");
    expect(d.commissionPercent).toBe(10);
    expect(d.commissionAcceptedAt).toEqual(new Date("2026-12-03T12:00:00Z"));
    expect(d.storeExpiresAt).toEqual(new Date("2026-12-10T00:00:00Z"));
    for (const [enc, plain] of [[d.apiKeyEnc, API_KEY], [d.claimTokenEnc, CLAIM], [d.webhookSecretEnc, HOOK_SECRET]] as const) {
      expect(enc).not.toBeNull();
      expect(enc).not.toContain(plain);
      expect(decrypt(enc!)).toBe(plain);
    }
  });

  it.each([4, 11, 7.5, 0])("rejects commission %s", async (c) => {
    const { creem, calls } = fakeCreem();
    await expect(onboardDeveloperStore(deps(creem), SEED.developer, { commissionPercent: c, consent: true })).rejects.toMatchObject({ status: 400 });
    expect(calls.sandbox).toBe(0);
  });

  it("rejects missing consent", async () => {
    const { creem, calls } = fakeCreem();
    await expect(onboardDeveloperStore(deps(creem), SEED.developer, { commissionPercent: 10, consent: false })).rejects.toMatchObject({ status: 400, code: "consent_required" });
    expect(calls.sandbox).toBe(0);
  });

  it("split failure: store kept, status calculated, splitId null", async () => {
    const { creem } = fakeCreem({ splitFails: true });
    const res = await onboardDeveloperStore(deps(creem), SEED.developer, input);
    expect(res.splitStatus).toBe("calculated");
    const d = (await core.getDeveloper(SEED.developer))!;
    expect(d.splitId).toBeNull();
    expect(d.storeId).toBe("sto_1");
    expect(d.commissionPercent).toBe(10);
  });

  it("no platform store id: calculated, no split call", async () => {
    const { creem, calls } = fakeCreem();
    const res = await onboardDeveloperStore(deps(creem, null), SEED.developer, input);
    expect(res.splitStatus).toBe("calculated");
    expect(calls.split).toHaveLength(0);
  });

  it("webhook failure: store still saved, secret null", async () => {
    const { creem } = fakeCreem({ webhookFails: true });
    const res = await onboardDeveloperStore(deps(creem), SEED.developer, input);
    expect(res.splitStatus).toBe("split");
    const d = (await core.getDeveloper(SEED.developer))!;
    expect(d.storeId).toBe("sto_1");
    expect(d.webhookSecretEnc).toBeNull();
  });

  it("calling twice creates one sandbox and one split, returns same claim token", async () => {
    const { creem, calls } = fakeCreem();
    await onboardDeveloperStore(deps(creem), SEED.developer, input);
    const again = await onboardDeveloperStore(deps(creem), SEED.developer, input);
    expect(calls.sandbox).toBe(1);
    expect(calls.split).toHaveLength(1);
    expect(calls.webhook).toHaveLength(1);
    expect(again).toEqual({ splitStatus: "split", claimUrl: CLAIM_URL, claimToken: CLAIM });
  });

  it("parallel calls create one sandbox", async () => {
    const { creem, calls } = fakeCreem();
    await Promise.all([onboardDeveloperStore(deps(creem), SEED.developer, input), onboardDeveloperStore(deps(creem), SEED.developer, input)]);
    expect(calls.sandbox).toBe(1);
  });

  it("changed commission deletes and recreates the split", async () => {
    const { creem, calls } = fakeCreem();
    await onboardDeveloperStore(deps(creem), SEED.developer, input);
    const res = await onboardDeveloperStore(deps(creem), SEED.developer, { commissionPercent: 7, consent: true });
    expect(res.splitStatus).toBe("split");
    expect(calls.sandbox).toBe(1);
    expect(calls.deleted).toEqual(["split_1"]);
    expect(calls.split).toHaveLength(2);
    expect((calls.split[1] as { percent: number }).percent).toBe(7);
    const d = (await core.getDeveloper(SEED.developer))!;
    expect(d.splitId).toBe("split_2");
    expect(d.commissionPercent).toBe(7);
  });

  it("retry after a failed split creates it on the second call", async () => {
    const bad = fakeCreem({ splitFails: true });
    await onboardDeveloperStore(deps(bad.creem), SEED.developer, input);
    const good = fakeCreem();
    const res = await onboardDeveloperStore(deps(good.creem), SEED.developer, input);
    expect(res.splitStatus).toBe("split");
    expect(good.calls.sandbox).toBe(0);
  });

  it("response never contains the api key or webhook secret", async () => {
    const { creem } = fakeCreem();
    const res = JSON.stringify(await onboardDeveloperStore(deps(creem), SEED.developer, input));
    expect(res).not.toContain(API_KEY);
    expect(res).not.toContain(HOOK_SECRET);
  });
});

describe("POST /api/developers/store handler", () => {
  const post = (handler: ReturnType<typeof createStoreHandler>, uid: string | null, body: unknown = input) =>
    handler(new Request("http://localhost/api/developers/store", { method: "POST", headers: { "content-type": "application/json", ...(uid ? { "x-user-id": uid } : {}) }, body: JSON.stringify(body) }), undefined);

  it("401 without persona, 403 for member and supporter", async () => {
    const { creem, calls } = fakeCreem();
    const h = createStoreHandler(() => deps(creem));
    expect((await post(h, null)).status).toBe(401);
    expect((await post(h, SEED.users.member)).status).toBe(403);
    expect((await post(h, SEED.users.supporter)).status).toBe(403);
    expect(calls.sandbox).toBe(0);
  });

  it("developer gets 200 with splitStatus and claim data, no secrets", async () => {
    const { creem } = fakeCreem();
    const h = createStoreHandler(() => deps(creem));
    const r = await post(h, SEED.users.developer);
    expect(r.status).toBe(200);
    const text = await r.text();
    expect(JSON.parse(text)).toEqual({ ok: true, data: { splitStatus: "split", claimUrl: CLAIM_URL, claimToken: CLAIM } });
    expect(text).not.toContain(API_KEY);
    expect(text).not.toContain(HOOK_SECRET);
  });

  it("400 for commission 4 / 11 / no consent", async () => {
    const { creem } = fakeCreem();
    const h = createStoreHandler(() => deps(creem));
    for (const body of [{ commissionPercent: 4, consent: true }, { commissionPercent: 11, consent: true }, { commissionPercent: 10, consent: false }]) {
      expect((await post(h, SEED.users.developer, body)).status).toBe(400);
    }
  });
});
