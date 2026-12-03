import { describe, it, expect, vi } from "vitest";
import { createFakeCore } from "../../src/core/fake";
import { runRadar, splitIdea, RadarError } from "../../src/intel/radar";
import { makeRadarHandlers } from "../../src/intel/radar-handlers";
import type { KeenableClient } from "../../src/intel/keenable";

const ideas = [{ id: "i1", communityId: "c1", title: "Snake x 2048", body: "" }, { id: "i2", communityId: "c1", title: "Chess meets Tetris", body: "" }];
const kn = (mode: "live" | "mock", hit: (q: string) => string[]): KeenableClient => ({
  mode, fetchPages: async () => [], search: async (q) => hit(q).map((url) => ({ title: `${q} review`, url })),
});
function mk(quotaOk = true, withList = true) {
  const core: any = createFakeCore();
  // The fake core now implements listIdeas, so a core WITHOUT it must be made explicit.
  core.listIdeas = withList ? vi.fn(async () => ideas) : undefined;
  core.consumeQuota = vi.fn().mockResolvedValue({ ok: quotaOk, remaining: 1 });
  core.refundQuota = vi.fn().mockResolvedValue(undefined);
  return core;
}

describe("splitIdea", () => {
  it("splits combinations", () => {
    expect(splitIdea("Snake x 2048")).toEqual(["Snake", "2048"]);
    expect(splitIdea("Chess meets Tetris")).toEqual(["Chess", "Tetris"]);
    expect(splitIdea("Pong + Doom")).toEqual(["Pong", "Doom"]);
    expect(splitIdea("Port Doom to the web")).toBeNull();
  });
});

describe("runRadar", () => {
  it("says similar found with sources, or no close match found without; never 'never done'", async () => {
    const core = mk();
    const keenable = kn("live", (q) => (q.includes("Snake") ? ["https://a.com/x", "https://a.com/x/"] : []));
    const v = await runRadar({ communityId: "c1", keenable, core, developerId: "d1" });
    expect(v.items[0]).toMatchObject({ group: "ideas", text: "Snake x 2048: similar found", sources: ["https://a.com/x"] });
    expect(v.items[1]).toMatchObject({ text: "Chess meets Tetris: no close match found", sources: [] });
    expect(JSON.stringify(v).toLowerCase()).not.toContain("never");
    expect(v.items[0].note).toBeUndefined();
  });
  it("labels mock data", async () => {
    const v = await runRadar({ communityId: "c1", keenable: kn("mock", () => []), core: mk(), developerId: "d1" });
    expect(v.items.every((i) => i.note === "mock data")).toBe(true);
  });
  it("refuses when quota is used up, without searching", async () => {
    const search = vi.fn();
    await expect(runRadar({ communityId: "c1", keenable: { mode: "live", search, fetchPages: async () => [] }, core: mk(false), developerId: "d1" })).rejects.toMatchObject({ code: "quota" });
    expect(search).not.toHaveBeenCalled();
  });
  it("refunds quota and reports upstream error when search fails", async () => {
    const core = mk();
    const keenable: KeenableClient = { mode: "live", fetchPages: async () => [], search: async () => { throw new Error("down"); } };
    await expect(runRadar({ communityId: "c1", keenable, core, developerId: "d1" })).rejects.toBeInstanceOf(RadarError);
    expect(core.refundQuota).toHaveBeenCalledWith("d1", "research", 1);
  });
  it("is unavailable (and costs nothing) when listIdeas is missing", async () => {
    const core = mk(true, false);
    await expect(runRadar({ communityId: "c1", keenable: kn("live", () => []), core, developerId: "d1" })).rejects.toMatchObject({ code: "unavailable" });
    expect(core.consumeQuota).not.toHaveBeenCalled();
  });
});

describe("radar route", () => {
  const req = (uid?: string, body: unknown = { communityId: "c1" }) =>
    new Request("http://x/api/radar", { method: "POST", headers: uid ? { "x-user-id": uid } : {}, body: JSON.stringify(body) });
  const h = (core: any) => makeRadarHandlers(() => ({ core, keenable: kn("live", () => []) }));
  it("401 anonymous, 400 bad body, 403 non-developer, 429 quota, 503 missing method, 200 ok", async () => {
    const core = mk(); core.getDeveloperByUser = vi.fn(async () => ({ id: "d1" }));
    expect((await h(core).POST(req())).status).toBe(401);
    expect((await h(core).POST(req("u", {}))).status).toBe(400);
    const nodev = mk(); nodev.getDeveloperByUser = vi.fn(async () => null);
    expect((await h(nodev).POST(req("u"))).status).toBe(403);
    const noq = mk(false); noq.getDeveloperByUser = vi.fn(async () => ({ id: "d1" }));
    expect((await h(noq).POST(req("u"))).status).toBe(429);
    const nolist = mk(true, false); nolist.getDeveloperByUser = vi.fn(async () => ({ id: "d1" }));
    expect((await h(nolist).POST(req("u"))).status).toBe(503);
    const r = await h(core).POST(req("u"));
    expect(r.status).toBe(200);
    expect((await r.json()).data.items).toHaveLength(2);
  });
});
