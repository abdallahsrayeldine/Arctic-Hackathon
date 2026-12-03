// H-A3-002: CREEM test API answers 400 "Please provide a valid URL" for an http://localhost webhook URL.
// Onboarding must still create the store, and webhooks forwarded by `creem listen` (signed with its session
// secret) must still be accepted for a developer store that has no stored webhook secret.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createCreemClient } from "../../src/commerce/creem-client";
import { onboardDeveloperStore } from "../../src/commerce/onboarding";
import { createDeveloperWebhookHandler } from "../../src/commerce/webhooks";
import { createFakeCore } from "../../src/core/fake";
import { SEED } from "../../src/contracts/seed-ids";
import { DEV_STORE, NOW, fixture, makeTestCore, sign } from "../commerce/helpers";

const live = JSON.parse(readFileSync("tests/commerce/fixtures/creem-live-webhooks.json", "utf8"))[0];

describe("CREEM rejects a localhost webhook URL", () => {
  it("onboarding keeps the store with webhookSecretEnc null when POST /v1/webhooks returns the real 400", async () => {
    const fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/v1/sandboxes")) return Response.json({ apiKey: "creem_test_FAKE-KEY-1", storeId: "sto_dev", claimToken: "tok", claimUrl: "https://creem.io/claim", expiresAt: "2026-12-10T14:05:13.000Z" });
      if (url.endsWith("/v1/splits")) return Response.json({ id: "split_1" });
      if (url.endsWith("/v1/webhooks")) return Response.json(live.body, { status: live.status });
      throw new Error(`unexpected ${url}`);
    }) as typeof globalThis.fetch;
    const core = createFakeCore();
    const creem = createCreemClient({ fetch, sleep: async () => {} });
    const r = await onboardDeveloperStore({ core, creem, platformStoreId: "sto_platform", appUrl: "http://localhost:3000" }, SEED.developer, { commissionPercent: 10, consent: true });
    expect(r.splitStatus).toBe("split");
    const dev = await core.getDeveloper(SEED.developer);
    expect(dev?.storeId).toBe("sto_dev");
    expect(dev?.webhookSecretEnc).toBeNull();
  });

  it("a developer store without a stored secret accepts a delivery signed with the creem listen secret", async () => {
    const t = makeTestCore();
    const dev = (await t.core.getDeveloperByStoreId(DEV_STORE))!;
    await t.core.saveDeveloperStore(dev.id, { ...dev, webhookSecretEnc: null });
    const handler = createDeveloperWebhookHandler(() => ({ core: t.core, now: () => NOW, env: { CREEM_LISTEN_WEBHOOK_SECRET: "whsec_listen" } }));
    const raw = JSON.stringify(fixture("checkout-completed-backer"));
    const ok = await handler(new Request("http://localhost/w", { method: "POST", body: raw, headers: { "creem-signature": sign(raw, "whsec_listen") } }), { params: Promise.resolve({ storeId: DEV_STORE }) });
    expect(ok.status).toBe(200);
    const bad = await handler(new Request("http://localhost/w", { method: "POST", body: raw, headers: { "creem-signature": sign(raw, "whsec_other") } }), { params: Promise.resolve({ storeId: DEV_STORE }) });
    expect(bad.status).toBe(401);
  });
});
