import { describe, it, expect, vi } from "vitest";
import { createFakeCore } from "../../src/core/fake";
import { runFinder, repoLink } from "../../src/intel/finder";
import { makeFinderHandlers } from "../../src/intel/finder-handlers";
import type { KeenableClient } from "../../src/intel/keenable";

const kn = (mode: "live" | "mock", results: { title: string; url: string; snippet?: string }[] | Error): KeenableClient => ({
  mode, fetchPages: async () => [], search: async () => { if (results instanceof Error) throw results; return results; },
});
const core = (devs: any[]) => { const c: any = createFakeCore(); c.searchDevelopers = vi.fn(async () => devs); return c; };

describe("repoLink", () => {
  it("accepts only https github.com owner/repo", () => {
    expect(repoLink("https://github.com/o/r/issues/3")).toBe("https://github.com/o/r");
    expect(repoLink("http://github.com/o/r")).toBeNull();
    expect(repoLink("https://evilgithub.com/o/r")).toBeNull();
    expect(repoLink("https://github.com/o")).toBeNull();
    expect(repoLink("javascript:alert(1)")).toBeNull();
  });
});
describe("runFinder", () => {
  it("lists platform developers first, then public repos, without emails", async () => {
    const v = await runFinder({ query: "snake game", core: core([{ id: "d1", name: "Dev", bio: "Makes snake games, mail me@x.com", profileUrl: "/d/d1" }]),
      keenable: kn("live", [{ title: "snake", url: "https://github.com/o/snake", snippet: "contact a@b.io" }, { title: "blog", url: "https://blog.example/x" }, { title: "dup", url: "https://github.com/o/snake/" }]) });
    expect(v.items.map((i) => i.sources[0])).toEqual(["/d/d1", "https://github.com/o/snake"]);
    expect(JSON.stringify(v)).not.toMatch(/@/);
  });
  it("keeps platform developers when Keenable fails", async () => {
    const v = await runFinder({ query: "snake", core: core([{ id: "d1", name: "Dev", bio: "b", profileUrl: null }]), keenable: kn("live", new Error("down")) });
    expect(v.items.length).toBe(1);
  });
  it("labels mock results", async () => {
    const v = await runFinder({ query: "snake", core: core([]), keenable: kn("mock", [{ title: "t", url: "https://github.com/o/r" }]) });
    expect(v.items[0].note).toBe("mock data");
  });
});
describe("POST /api/developers/search", () => {
  const h = makeFinderHandlers(() => ({ core: core([]), keenable: kn("live", []) }));
  const req = (body: unknown, uid?: string) => new Request("http://x", { method: "POST", headers: uid ? { "x-user-id": uid, cookie: `my_uid=${uid}` } : {}, body: JSON.stringify(body) });
  it("401 without a persona, 400 for a short query, 200 for a member", async () => {
    expect((await h.POST(req({ query: "snake" }))).status).toBe(401);
    expect((await h.POST(req({ query: "ab" }, "u_member"))).status).toBe(400);
    expect((await h.POST(req({ query: "snake" }, "u_member"))).status).toBe(200);
  });
});
