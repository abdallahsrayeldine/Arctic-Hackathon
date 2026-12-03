import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const L: any = require("../../games/snake2048/logic.js");

describe("snake2048 logic", () => {
  it("merges adjacent equal body segments in a chain", () => {
    const s = L.newGame({ size: 10, rng: L.makeRng(1) });
    s.vals = [0, 2, 2, 4];
    s.cells = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }, { x: 2, y: 5 }];
    expect(L.mergeBody(s)).toBe(12);
    expect(s.vals).toEqual([0, 8]);
    expect(s.cells).toHaveLength(2);
  });
  it("eating a 2 next to a 2 merges to 4", () => {
    const s = L.newGame({ size: 10, rng: L.makeRng(2) });
    s.tiles = [{ x: 6, y: 5, v: 2 }];
    const r = L.step(s);
    expect(r.ate).toBe(true);
    expect(s.vals).toEqual([0, 4]);
  });
  it("wall ends the game and reverse is blocked", () => {
    const s = L.newGame({ size: 10, rng: L.makeRng(3) });
    expect(L.setDirection(s, "left")).toBe(false);
    s.cells = [{ x: 9, y: 5 }, { x: 8, y: 5 }];
    s.tiles = [];
    expect(L.step(s).over).toBe(true);
  });
});
