// H-A4-002: failed Pulse / agent test / play must refund the quota they charged; a bad refresh must not overwrite a good Pulse.
import { describe, it, expect, vi } from "vitest";
import { SEED } from "../../src/contracts/seed-ids";
import { createFakeCore } from "../../src/core/fake";
import { runPulse } from "../../src/intel/pulse";
import { setup } from "../intel/helpers";

const req = (uid: string | null) => new Request("http://x/api", { method: "POST", headers: uid ? { "x-user-id": uid } : {} });
const idea = { id: "i1", communityId: "c1", title: "Snake x 2048", body: "" };
const keenable = { mode: "live" as const, search: async () => [{ title: "t", url: "https://a.com/p/" }], fetchPages: async () => [{ url: "https://a.com/p/", content: "x" }] };
const claude = (out: string) => ({ mode: "live" as const, complete: vi.fn().mockResolvedValue(out) });
const left = async (core: ReturnType<typeof createFakeCore>, kind: "research" | "agentTest" | "sandboxMinutes") => (await core.consumeQuota(SEED.developer, kind, 0)).remaining;

describe("H-A4-002", () => {
  it("failed Pulse refresh refunds research quota", async () => {
    const core = createFakeCore();
    const before = await left(core, "research");
    await expect(runPulse({ idea, keenable, claude: claude("not json"), core, developerId: SEED.developer, refresh: true })).rejects.toBeDefined();
    expect(await left(core, "research")).toBe(before);
  });
  it("a refresh with zero sourced items keeps the cached Pulse, costs nothing", async () => {
    const core = createFakeCore();
    const ok = JSON.stringify({ likes: [{ text: "fun", url: "https://a.com/p" }], dislikes: [], requests: [] });
    await runPulse({ idea, keenable, claude: claude(ok), core, developerId: SEED.developer, refresh: true });
    const before = await left(core, "research");
    const empty = JSON.stringify({ likes: [{ text: "x", url: "https://evil.com" }], dislikes: [], requests: [] });
    const v = await runPulse({ idea, keenable, claude: claude(empty), core, developerId: SEED.developer, refresh: true });
    expect(v.items.map((i) => i.text)).toEqual(["fun"]);
    expect(v.cached).toBe(true);
    expect(await left(core, "research")).toBe(before);
  });
  it("URL variants (http, www, fragment) still match a fetched source", async () => {
    const core = createFakeCore();
    const out = JSON.stringify({ likes: [{ text: "fun", url: "http://www.a.com/p#top" }], dislikes: [], requests: [] });
    const v = await runPulse({ idea, keenable, claude: claude(out), core, developerId: SEED.developer, refresh: true });
    expect(v.items.length).toBe(1);
  });
  it("mock mode read falls back to the real cached Pulse", async () => {
    const core = createFakeCore();
    await core.saveResearch({ key: `pulse:${idea.id}`, type: "pulse", json: { items: [{ group: "likes", text: "real", sources: ["https://a.com"] }], generatedAt: "2026-12-03T00:00:00Z" }, sources: ["https://a.com"] });
    const v = await runPulse({ idea, keenable: { ...keenable, mode: "mock" }, claude: claude("x"), core });
    expect(v.items[0].text).toBe("real");
  });
  it("failed agent test refunds the charged quota", async () => {
    const s = setup([{ "/home/user/secrets.txt": "" }, {}]); // no report.json: times out after the charge
    const c = (await (await s.h.create(new Request("http://x", { method: "POST", headers: { "x-user-id": SEED.users.developer } , body: JSON.stringify({ projectId: SEED.project, version: "1", stage: "beta", repoUrl: "https://github.com/o/r", subdir: "", rightsConfirmed: true }) }))).json()).data;
    await s.settle();
    const before = await left(s.core, "agentTest");
    expect((await s.h.test(req(SEED.users.developer), c.id)).status).toBe(502);
    expect(await left(s.core, "agentTest")).toBe(before);
  });
  it("play that fails after charging refunds the minutes", async () => {
    const s = setup([{ "/home/user/secrets.txt": "" }, {}]);
    const r = await s.core.createRelease({ projectId: SEED.project, version: "1", stage: "beta", repoUrl: "https://github.com/o/r", subdir: "" });
    await s.core.updateRelease(r.id, { checkStatus: "passed", published: true });
    await s.core.grantEntitlement(SEED.users.supporter, SEED.project, "premium", null);
    (s.boat.host as any).mockRejectedValueOnce(new Error("no url"));
    const before = await left(s.core, "sandboxMinutes");
    expect((await s.h.play(req(SEED.users.supporter), r.id)).status).toBe(502);
    expect(await left(s.core, "sandboxMinutes")).toBe(before);
  });
  it("mock play URL uses the demo-server slug, not the release id", async () => {
    const s = setup([{}, { mode: "mock" }]);
    const r = await s.core.createRelease({ projectId: SEED.project, version: "1", stage: "beta", repoUrl: "https://github.com/o/r", subdir: "" });
    await s.core.updateRelease(r.id, { checkStatus: "passed", published: true });
    await s.core.grantEntitlement(SEED.users.supporter, SEED.project, "premium", null);
    const d = (await (await s.h.play(req(SEED.users.supporter), r.id)).json()).data;
    expect(d.url).toBe("http://localhost:4001/snake2048/");
  });
});
