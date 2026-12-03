// H-A4-003: Radar called any search hit "similar found"; a hit must name every part of the idea, and mock must say so.
import { describe, it, expect, vi } from "vitest";
import { createFakeCore } from "../../src/core/fake";
import { runRadar } from "../../src/intel/radar";

const ideas = [{ id: "i1", communityId: "c1", title: "Chess meets Tetris", body: "" }];
const core = (list = ideas) => { const c: any = createFakeCore(); c.listIdeas = async () => list; c.consumeQuota = vi.fn().mockResolvedValue({ ok: true, remaining: 1 }); return c; };
const kn = (mode: "live" | "mock", title: string) => ({ mode, fetchPages: async () => [], search: async () => [{ title, url: "https://a.com/x", snippet: "" }] });

describe("H-A4-003", () => {
  it("an unrelated hit does not make 'similar found'", async () => {
    const v = await runRadar({ communityId: "c1", keenable: kn("live", "Best chess sets of 2026"), core: core(), developerId: "d" });
    expect(v.items[0]).toMatchObject({ text: "Chess meets Tetris: no close match found", sources: [] });
  });
  it("a hit naming both games is similar", async () => {
    const v = await runRadar({ communityId: "c1", keenable: kn("live", "Chess Tetris mashup"), core: core(), developerId: "d" });
    expect(v.items[0].text).toBe("Chess meets Tetris: similar found");
  });
  it("mock verdicts are marked (mock)", async () => {
    const v = await runRadar({ communityId: "c1", keenable: kn("mock", "Chess Tetris mashup"), core: core(), developerId: "d" });
    expect(v.items[0].text).toBe("Chess meets Tetris: similar found (mock)");
  });
  it("a community with no ideas costs no quota", async () => {
    const c = core([]);
    await runRadar({ communityId: "c1", keenable: kn("live", "x"), core: c, developerId: "d" });
    expect(c.consumeQuota).not.toHaveBeenCalled();
  });
});
