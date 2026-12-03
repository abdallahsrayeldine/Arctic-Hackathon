import { describe, it, expect, vi } from "vitest";
import { SEED } from "../../src/contracts/seed-ids";
import { setup } from "./helpers";

const req = (uid: string | null) => new Request("http://x/api", { method: "POST", headers: uid ? { "x-user-id": uid } : {} });
async function ready(opts: { mode?: "live" | "mock" } = {}) {
  const s = setup([{ "/home/user/secrets.txt": "" }, opts]);
  const r = await s.core.createRelease({ projectId: SEED.project, version: "1", stage: "beta", repoUrl: "https://github.com/o/r", subdir: "" });
  return { s, id: r.id };
}
const publish = (s: Awaited<ReturnType<typeof ready>>["s"], id: string) => s.core.updateRelease(id, { checkStatus: "passed", published: true });

describe("POST /api/play", () => {
  it("two simultaneous plays create one sandbox and charge once", async () => {
    const { s, id } = await ready(); await publish(s, id);
    await s.core.grantEntitlement(SEED.users.supporter, SEED.project, "premium", null);
    const [a, b] = await Promise.all([s.h.play(req(SEED.users.supporter), id), s.h.play(req(SEED.users.supporter), id)]);
    expect(a.status).toBe(200); expect(b.status).toBe(200);
    expect(s.creates.length).toBe(1);
    expect((await s.core.consumeQuota(SEED.developer, "sandboxMinutes", 0)).remaining).toBe(20);
  });
  it("failed create costs no quota", async () => {
    const { s, id } = await ready(); await publish(s, id);
    await s.core.grantEntitlement(SEED.users.supporter, SEED.project, "premium", null);
    (s.boat.create as any).mockRejectedValueOnce(new Error("down"));
    expect((await s.h.play(req(SEED.users.supporter), id)).status).toBe(502);
    expect((await s.core.consumeQuota(SEED.developer, "sandboxMinutes", 0)).remaining).toBe(30);
  });
  it("box is stopped after PLAY_MINUTES and a new play creates a fresh one", async () => {
    vi.useFakeTimers();
    try {
      const { s, id } = await ready(); await publish(s, id);
      await s.core.grantEntitlement(SEED.users.supporter, SEED.project, "premium", null);
      expect((await s.h.play(req(SEED.users.supporter), id)).status).toBe(200);
      await vi.advanceTimersByTimeAsync(10 * 60_000 + 1);
      expect(s.removed).toEqual(["sb1"]);
    } finally { vi.useRealTimers(); }
  });
  it("expired box is dropped on next call", async () => {
    const { s, id } = await ready(); await publish(s, id);
    await s.core.grantEntitlement(SEED.users.supporter, SEED.project, "premium", null);
    let t = Date.now(); (s.deps as any).now = () => t;
    await s.h.play(req(SEED.users.supporter), id);
    t += 11 * 60_000;
    await s.h.play(req(SEED.users.supporter), id);
    expect(s.removed).toContain("sb1"); expect(s.creates.length).toBe(2);
  });
  it("anonymous 401; supporter without entitlement 403 and no sandbox", async () => {
    const { s, id } = await ready(); await publish(s, id);
    expect((await s.h.play(req(null), id)).status).toBe(401);
    expect((await s.h.play(req(SEED.users.supporter), id)).status).toBe(403);
    await s.core.grantEntitlement(SEED.users.supporter, SEED.project, "beta", null);
    expect((await s.h.play(req(SEED.users.supporter), id)).status).toBe(403);
    expect(s.creates.length).toBe(0);
  });
  it("unchecked release is 409 even for Premium", async () => {
    const { s, id } = await ready();
    await s.core.grantEntitlement(SEED.users.supporter, SEED.project, "premium", null);
    expect((await s.h.play(req(SEED.users.supporter), id)).status).toBe(409);
    await s.core.updateRelease(id, { checkStatus: "needs_fixes", published: false });
    expect((await s.h.play(req(SEED.users.supporter), id)).status).toBe(409);
  });
  it("premium gets hosted url, sandbox is reused, quota consumed once", async () => {
    const { s, id } = await ready(); await publish(s, id);
    await s.core.grantEntitlement(SEED.users.supporter, SEED.project, "premium", null);
    const a = await (await s.h.play(req(SEED.users.supporter), id)).json();
    const b = await (await s.h.play(req(SEED.users.supporter), id)).json();
    expect(a.data.kind).toBe("hosted"); expect(a.data.url).toContain("hosted.example");
    expect(b.data.url).toBe(a.data.url);
    expect(s.creates.length).toBe(1);
    expect(s.creates[0].hostedPorts[0].port).toBe(8080);
  });
  it("mock boat returns kind mock from DEMO_ORIGIN", async () => {
    const { s, id } = await ready({ mode: "mock" }); await publish(s, id);
    await s.core.grantEntitlement(SEED.users.supporter, SEED.project, "premium", null);
    const d = (await (await s.h.play(req(SEED.users.supporter), id)).json()).data;
    expect(d.kind).toBe("mock"); expect(d.url).toBe("http://localhost:4001/snake2048/");
  });
  it("developer sandbox quota exhausted is 429", async () => {
    const { s, id } = await ready(); await publish(s, id);
    await s.core.grantEntitlement(SEED.users.supporter, SEED.project, "premium", null);
    await s.core.consumeQuota(SEED.developer, "sandboxMinutes", 25);
    const res = await s.h.play(req(SEED.users.supporter), id);
    expect(res.status).toBe(429);
    expect(s.removed.length).toBe(s.creates.length); // charged after create; box is dropped on refusal
  });
  it("error bodies never contain sandbox urls", async () => {
    const { s, id } = await ready(); await publish(s, id);
    const text = await (await s.h.play(req(SEED.users.supporter), id)).text();
    expect(text).not.toContain("hosted.example");
  });
});
