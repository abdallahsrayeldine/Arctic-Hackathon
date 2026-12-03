import { afterEach, describe, expect, it } from "vitest";
import { api, request, setApiDeps } from "../../src/web/api";

const ok = (data: unknown) => new Response(JSON.stringify({ ok: true, data }), { status: 200, headers: { "content-type": "application/json" } });
type Call = { path: string; method: string; body: unknown };
function recorder(data: unknown = {}) {
  const calls: Call[] = [];
  const f = (async (path: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ path: String(path), method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return ok(data);
  }) as typeof fetch;
  return { calls, f };
}
afterEach(() => setApiDeps());

describe("request", () => {
  it("returns success data", async () => {
    const { f, calls } = recorder({ a: 1 });
    const r = await request("/api/x", { method: "POST", body: { z: 1 } }, { fetch: f, fixtures: false });
    expect(r).toEqual({ ok: true, data: { a: 1 } });
    expect(calls[0]).toEqual({ path: "/api/x", method: "POST", body: { z: 1 } });
  });
  it("returns a valid error envelope as-is even with fixtures on", async () => {
    const f = (async () => new Response(JSON.stringify({ ok: false, error: { code: "forbidden", message: "nope" } }), { status: 403 })) as typeof fetch;
    const r = await request("/api/x", { fixture: () => 1 }, { fetch: f, fixtures: true });
    expect(r).toEqual({ ok: false, error: { code: "forbidden", message: "nope" } });
  });
  it("falls back to fixture on 404 HTML only when fixtures enabled", async () => {
    const f = (async () => new Response("<html>404</html>", { status: 404 })) as typeof fetch;
    expect(await request("/api/x", { fixture: () => 7 }, { fetch: f, fixtures: true })).toEqual({ ok: true, data: 7, fixture: true });
    const off = await request("/api/x", { fixture: () => 7 }, { fetch: f, fixtures: false });
    expect(off.ok).toBe(false);
    if (!off.ok) expect(off.error.code).toBe("bad_response");
    const noFix = await request("/api/x", {}, { fetch: f, fixtures: true });
    expect(noFix.ok).toBe(false);
  });
  it("treats malformed envelopes as bad_response", async () => {
    const f = (async () => new Response(JSON.stringify({ hello: 1 }))) as typeof fetch;
    const r = await request("/api/x", {}, { fetch: f, fixtures: false });
    expect(r.ok === false && r.error.code).toBe("bad_response");
  });
  it("reports network errors, with fixture fallback when enabled", async () => {
    const f = (async () => { throw new Error("boom"); }) as typeof fetch;
    const r = await request("/api/x", {}, { fetch: f, fixtures: false });
    expect(r).toEqual({ ok: false, error: { code: "network", message: "boom" } });
    expect(await request("/api/x", { fixture: () => 2 }, { fetch: f, fixtures: true })).toEqual({ ok: true, data: 2, fixture: true });
  });
});

describe("api methods", () => {
  const cases: [string, (() => Promise<unknown>), string, string, unknown][] = [
    ["listPersonas", () => api.listPersonas(), "GET", "/api/session?list=1", undefined],
    ["currentUser", () => api.currentUser(), "GET", "/api/session", undefined],
    ["setPersona", () => api.setPersona("u_dev"), "POST", "/api/session", { userId: "u_dev" }],
    ["communities", () => api.communities(), "GET", "/api/communities", undefined],
    ["createCommunity", () => api.createCommunity({ name: "Abc", description: "d" }), "POST", "/api/communities", { name: "Abc", description: "d" }],
    ["ideas", () => api.ideas("c_modding"), "GET", "/api/ideas?communityId=c_modding", undefined],
    ["createIdea", () => api.createIdea({ communityId: "c", title: "Title", body: "b" }), "POST", "/api/ideas", { communityId: "c", title: "Title", body: "b" }],
    ["vote", () => api.vote("i_1"), "POST", "/api/ideas/i_1/vote", {}],
    ["comments", () => api.comments("i_1"), "GET", "/api/ideas/i_1/comments", undefined],
    ["addComment", () => api.addComment("i_1", "hi"), "POST", "/api/ideas/i_1/comments", { body: "hi" }],
    ["projects", () => api.projects(), "GET", "/api/projects", undefined],
    ["projects filtered", () => api.projects({ communityId: "c_modding", mine: true }), "GET", "/api/projects?communityId=c_modding&mine=1", undefined],
    ["project", () => api.project("p_1"), "GET", "/api/projects/p_1", undefined],
    ["createProject", () => api.createProject({ communityId: "c", ideaId: null, name: "Nm", summary: "s", repoUrl: "https://x.io/r" }), "POST", "/api/projects", { communityId: "c", ideaId: null, name: "Nm", summary: "s", repoUrl: "https://x.io/r" }],
    ["follow", () => api.follow("p_1"), "POST", "/api/projects/p_1/follow", {}],
    ["feed", () => api.feed(), "GET", "/api/feed", undefined],
    ["devlogs", () => api.devlogs("p_1"), "GET", "/api/projects/p_1/devlogs", undefined],
    ["createDevlog", () => api.createDevlog("p_1", { title: "t", body: "b", visibility: "public" }), "POST", "/api/projects/p_1/devlogs", { title: "t", body: "b", visibility: "public" }],
    ["createReward", () => api.createReward("p_1", { minAmount: 500, description: "d", quantity: null }), "POST", "/api/projects/p_1/rewards", { minAmount: 500, description: "d", quantity: null }],
    ["setGoal", () => api.setGoal("p_1", { goalAmount: 1000, goalTitle: "g" }), "POST", "/api/projects/p_1/goal", { goalAmount: 1000, goalTitle: "g" }],
    ["me", () => api.me(), "GET", "/api/me", undefined],
    ["jams", () => api.jams(), "GET", "/api/jams", undefined],
    ["jams by community", () => api.jams("c_modding"), "GET", "/api/jams?communityId=c_modding", undefined],
    ["createJam", () => api.createJam({ communityId: "c", theme: "t", startsAt: "a", endsAt: "b" }), "POST", "/api/jams", { communityId: "c", theme: "t", startsAt: "a", endsAt: "b" }],
    ["enterJam", () => api.enterJam("j_1", "p_1"), "POST", "/api/jams/j_1/entries", { projectId: "p_1" }],
    ["voteJam", () => api.voteJam("j_1", "p_1"), "POST", "/api/jams/j_1/vote", { projectId: "p_1" }],
    ["createStore", () => api.createStore({ commissionPercent: 7, consent: true }), "POST", "/api/developers/store", { commissionPercent: 7, consent: true }],
    ["proCheckout", () => api.proCheckout(), "POST", "/api/developers/pro/checkout", {}],
    ["checkout", () => api.checkout({ projectId: "p_1", tier: "backer" }), "POST", "/api/checkout", { projectId: "p_1", tier: "backer" }],
    ["openBackerTier", () => api.openBackerTier("p_1"), "POST", "/api/projects/p_1/tiers", {}],
    ["pulse", () => api.pulse("i_1"), "GET", "/api/ideas/i_1/pulse", undefined],
    ["refreshPulse", () => api.refreshPulse("i_1"), "POST", "/api/ideas/i_1/pulse", {}],
    ["radar", () => api.radar("c_modding"), "POST", "/api/radar", { communityId: "c_modding" }],
    ["searchDevelopers", () => api.searchDevelopers("snake dev"), "POST", "/api/developers/search", { query: "snake dev" }],
    ["createRelease", () => api.createRelease({ projectId: "p", version: "1", stage: "beta", repoUrl: "https://x.io/r", subdir: "", rightsConfirmed: true }), "POST", "/api/releases", { projectId: "p", version: "1", stage: "beta", repoUrl: "https://x.io/r", subdir: "", rightsConfirmed: true }],
    ["release", () => api.release("r_1"), "GET", "/api/releases/r_1", undefined],
    ["testRelease", () => api.testRelease("r_1"), "POST", "/api/releases/r_1/test", {}],
    ["play", () => api.play("r_1"), "POST", "/api/play/r_1", {}],
  ];
  for (const [name, call, method, path, body] of cases) {
    it(`${name} -> ${method} ${path}`, async () => {
      const { f, calls } = recorder({});
      setApiDeps({ fetch: f, fixtures: false });
      const r = (await call()) as { ok: boolean };
      expect(r.ok).toBe(true);
      expect(calls).toEqual([{ path, method, body }]);
    });
  }
  it("never fakes money routes: a missing CREEM route is an error even with fixtures on", async () => {
    const f = (async () => new Response("<html>404</html>", { status: 404 })) as typeof fetch;
    setApiDeps({ fetch: f, fixtures: true });
    for (const r of [await api.createStore({ commissionPercent: 10, consent: true }), await api.checkout({ projectId: "p", tier: "backer" }), await api.proCheckout(), await api.openBackerTier("p")]) {
      expect(r.ok).toBe(false);
      expect((r as { fixture?: boolean }).fixture).toBeUndefined();
    }
  });
  it("still uses fixtures for non-money routes that are missing when enabled", async () => {
    const f = (async () => new Response("<html>404</html>", { status: 404 })) as typeof fetch;
    setApiDeps({ fetch: f, fixtures: true });
    const r = await api.pulse("i_snake2048");
    expect(r).toMatchObject({ ok: true, fixture: true });
  });
});
