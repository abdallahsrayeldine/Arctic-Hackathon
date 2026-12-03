// H-A4-005 (decision: the agent test must not use Claude): the agent test waited 5 minutes for a report that never came: boat's Claude login had expired (usage_limit/auth_expiry event).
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
  it("the agent test no longer needs an AI login: it runs a fixed script and sends no prompt", async () => {
    const s = setup([{ "/home/user/secrets.txt": "", "/home/user/report.json": JSON.stringify({ summary: "Automated smoke test (scripted, no AI)", bugs: [], fun_notes: "n" }) }, {}]);
    (s.boat as any).agentAuthExpired = async () => true; // an expired agent login must not matter any more
    const c = (await (await s.h.create(new Request("http://x", { method: "POST", headers: { "x-user-id": SEED.users.developer }, body: JSON.stringify({ projectId: SEED.project, version: "1", stage: "beta", repoUrl: "https://github.com/o/r", subdir: "games/snake2048", rightsConfirmed: true }) }))).json()).data;
    await s.settle();
    const res = await s.h.test(req(SEED.users.developer), c.id);
    expect(res.status).toBe(200);
    expect(s.prompts.length).toBe(0);
    const cmds = (s.boat.exec as any).mock.calls.map((x: any[]) => String(x[1]));
    expect(cmds.some((x: string) => x.startsWith("python3 /home/user/smoke.py '/home/user/repo/games/snake2048'"))).toBe(true);
    expect(s.removed).toContain("sb2");
  });
});
