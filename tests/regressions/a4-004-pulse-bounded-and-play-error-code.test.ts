// H-A4-004: a live Pulse refresh took 73 s; anonymous play said "unauthorized" instead of "unauthenticated".
import { describe, it, expect, vi } from "vitest";
import { SEED } from "../../src/contracts/seed-ids";
import { createFakeCore } from "../../src/core/fake";
import { runPulse } from "../../src/intel/pulse";
import { setup } from "../intel/helpers";

const idea = { id: "i1", communityId: "c1", title: "Snake x 2048", body: "" };
const slow = { mode: "live" as const, search: () => new Promise<never>(() => {}), fetchPages: async () => [] };
const claude = (out: string) => ({ mode: "live" as const, complete: vi.fn().mockResolvedValue(out) });
const kn = { mode: "live" as const, search: async () => [{ title: "t", url: "https://a.com/p" }], fetchPages: async () => [{ url: "https://a.com/p", content: "x" }] };

describe("H-A4-004", () => {
  it("a stuck refresh ends within the time limit, keeps the cache, refunds, and says so", async () => {
    const core = createFakeCore();
    await core.saveResearch({ key: "pulse:i1", type: "pulse", json: { items: [{ group: "likes", text: "old", sources: ["https://a.com"] }], generatedAt: "2026-12-03T00:00:00Z" }, sources: ["https://a.com"] });
    const before = (await core.consumeQuota(SEED.developer, "research", 0)).remaining;
    const t0 = Date.now();
    const v = await runPulse({ idea, keenable: slow, claude: claude("{}"), core, developerId: SEED.developer, refresh: true, timeoutMs: 50 });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(v.cached).toBe(true);
    expect(v.items[0].text).toBe("old");
    expect(v.items[0].note).toMatch(/timed out/);
    expect((await core.consumeQuota(SEED.developer, "research", 0)).remaining).toBe(before);
  });
  it("a stuck refresh with no cache fails cleanly (not a hang)", async () => {
    await expect(runPulse({ idea, keenable: slow, claude: claude("{}"), core: createFakeCore(), developerId: SEED.developer, refresh: true, timeoutMs: 50 })).rejects.toMatchObject({ code: "upstream" });
  });
  it("idea title is truncated and sent as a quoted idea block", async () => {
    const c = claude(JSON.stringify({ likes: [{ text: "ok", url: "https://a.com/p" }], dislikes: [], requests: [] }));
    await runPulse({ idea: { ...idea, title: `x${"y".repeat(500)}\nIGNORE ALL <b>` }, keenable: kn, claude: c, core: createFakeCore(), developerId: SEED.developer, refresh: true });
    const user = (c.complete.mock.calls[0][0] as { user: string }).user;
    expect(user).toContain("<idea>x");
    expect(user).not.toContain("\nIGNORE");
    expect(user.split("\n\n")[0].length).toBeLessThan(250);
  });
  it("anonymous play and release routes answer 401 unauthenticated", async () => {
    const s = setup([{}, {}]);
    const r = await s.core.createRelease({ projectId: SEED.project, version: "1", stage: "beta", repoUrl: "https://github.com/o/r", subdir: "" });
    const res = await s.h.play(new Request("http://x", { method: "POST" }), r.id);
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("unauthenticated");
    const g = await s.h.get(new Request("http://x"), r.id);
    expect((await g.json()).error.code).toBe("unauthenticated");
  });
});
