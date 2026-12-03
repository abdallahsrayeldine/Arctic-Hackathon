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
  it("a new game is in the ready state and does not tick until begun", () => {
    const s = L.newGame({ size: 10, rng: L.makeRng(4) });
    expect(s.started).toBe(false);
    expect(L.shouldTick(s, false)).toBe(false);
    expect(L.begin(s)).toBe(true);
    expect(s.started).toBe(true);
    expect(L.shouldTick(s, false)).toBe(true);
    expect(L.shouldTick(s, true)).toBe(false);
    s.over = true;
    expect(L.shouldTick(s, false)).toBe(false);
  });
  it("begin only works once and rejects unknown directions", () => {
    const s = L.newGame({ size: 10, rng: L.makeRng(5) });
    expect(L.begin(s, "sideways")).toBe(false);
    expect(s.started).toBe(false);
    expect(L.begin(s, "right")).toBe(true);
    expect(L.begin(s, "up")).toBe(false);
    expect(s.dir).toBe("right");
  });
  it("any first direction starts the game, turning the snake to face it", () => {
    for (const dir of ["up", "down", "left", "right"]) {
      const s = L.newGame({ size: 10, rng: L.makeRng(6) });
      expect(L.begin(s, dir)).toBe(true);
      expect(s.dir).toBe(dir);
      const head = s.cells[0];
      const tail = s.cells[1];
      expect(head.x - tail.x).toBe(L.DIRS[dir].x);
      expect(head.y - tail.y).toBe(L.DIRS[dir].y);
      expect(s.tiles.length).toBeGreaterThanOrEqual(2);
      for (const t of s.tiles) {
        expect(s.cells.some((c: { x: number; y: number }) => c.x === t.x && c.y === t.y)).toBe(false);
      }
      expect(L.step(s).moved).toBe(true);
    }
  });
  it("an untouched ready game never reaches the wall", () => {
    const s = L.newGame({ size: 10, rng: L.makeRng(7) });
    for (let i = 0; i < 50; i++) if (L.shouldTick(s, false)) L.step(s);
    expect(s.over).toBe(false);
    expect(s.cells[0]).toEqual({ x: 5, y: 5 });
  });
});
