// H-A4-005: the agent test waited 5 minutes for a report that never came: boat's Claude login had expired (usage_limit/auth_expiry event).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { SEED } from "../../src/contracts/seed-ids";
import { createBoatClient } from "../../src/sandbox/boat-client";
import { setup } from "../intel/helpers";

const fixture = readFileSync("tests/intel/fixtures/boat-events-auth-expiry.json", "utf8");
const req = (uid: string) => new Request("http://x", { method: "POST", headers: { "x-user-id": uid } });
const left = async (s: ReturnType<typeof setup>) => (await s.core.consumeQuota(SEED.developer, "agentTest", 0)).remaining;

describe("H-A4-005", () => {
  it("live client recognises the real auth_expiry event (redacted real response)", async () => {
    const f = (async () => new Response(fixture, { status: 200, headers: { "content-type": "application/json" } })) as unknown as typeof fetch;
    const c = createBoatClient({ fetch: f, apiKey: "boat_x", mode: "live" });
    expect(await c.agentAuthExpired!("bx1")).toBe(true);
  });
  it("other events do not count", async () => {
    const f = (async () => new Response(JSON.stringify({ events: [{ type: "prompt", data: {} }] }), { status: 200 })) as unknown as typeof fetch;
    expect(await createBoatClient({ fetch: f, apiKey: "boat_x", mode: "live" }).agentAuthExpired!("bx1")).toBe(false);
  });
  it("agent test fails fast with a clear 503, refunds the allowance and cleans up", async () => {
    const s = setup([{ "/home/user/secrets.txt": "" }, {}]);
    (s.boat as any).agentAuthExpired = async () => true;
    const c = (await (await s.h.create(new Request("http://x", { method: "POST", headers: { "x-user-id": SEED.users.developer }, body: JSON.stringify({ projectId: SEED.project, version: "1", stage: "beta", repoUrl: "https://github.com/o/r", subdir: "", rightsConfirmed: true }) }))).json()).data;
    await s.settle();
    const before = await left(s);
    const res = await s.h.test(req(SEED.users.developer), c.id);
    expect(res.status).toBe(503);
    const e = (await res.json()).error;
    expect(e.code).toBe("agent_unavailable");
    expect(e.message).toMatch(/not available live/);
    expect(await left(s)).toBe(before);
    expect(s.removed).toContain("sb2");
  });
});
