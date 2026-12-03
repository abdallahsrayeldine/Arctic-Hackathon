// H-A3-003: a real Pro payment was rejected with 401 because CREEM_LISTEN_WEBHOOK_SECRET was empty
// (`creem listen` did not show it; `creem webhooks secret <id>` returns it). Pin the behaviour:
// the platform route accepts the listen secret when the platform secret is unset, and with no secret at all it refuses.
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createPlatformWebhookHandler } from "../../src/commerce/webhooks";
import { createFakeCore } from "../../src/core/fake";
import { SEED } from "../../src/contracts/seed-ids";

const event = { id: "evt_pro_paid_1", eventType: "subscription.paid", object: { id: "sub_1", product: "prod_pro", current_period_end_date: "2030-01-01T00:00:00.000Z", metadata: { developerId: SEED.developer } } };
const raw = JSON.stringify(event);
const sign = (s: string) => createHmac("sha256", s).update(raw).digest("hex");
const req = (sig: string) => new Request("http://localhost/api/webhooks/creem/platform", { method: "POST", body: raw, headers: { "creem-signature": sig } });

describe("platform webhook secret from creem listen", () => {
  it("listen secret only: the real Pro event is accepted and the developer becomes Pro", async () => {
    const core = createFakeCore();
    const h = createPlatformWebhookHandler(() => ({ core, env: { CREEM_LISTEN_WEBHOOK_SECRET: "whsec_listen_test", CREEM_PLATFORM_WEBHOOK_SECRET: "" } }));
    expect((await h(req(sign("whsec_listen_test")))).status).toBe(200);
    expect((await core.getDeveloper(SEED.developer))?.plan).toBe("pro");
  });
  it("no secret configured at all: 401, nothing changes", async () => {
    const core = createFakeCore();
    const h = createPlatformWebhookHandler(() => ({ core, env: {} }));
    expect((await h(req(sign("anything")))).status).toBe(401);
    expect((await core.getDeveloper(SEED.developer))?.plan).toBe("free");
  });
});
