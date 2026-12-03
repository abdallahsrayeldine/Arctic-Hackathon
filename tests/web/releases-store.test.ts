import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { knownReleases, rememberRelease, RELEASES_KEY, type KnownRelease } from "../../src/web/releases-store";

class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
const g = globalThis as { localStorage?: unknown };
const r = (id: string, projectId = "p1", stage: "beta" | "stable" = "beta"): KnownRelease => ({ id, projectId, version: "0.1." + id, stage });

describe("releases-store", () => {
  let store: MemoryStorage;
  beforeEach(() => { store = new MemoryStorage(); g.localStorage = store; });
  afterEach(() => { delete g.localStorage; });

  it("is empty at first and remembers releases in order", () => {
    expect(knownReleases()).toEqual([]);
    rememberRelease(r("a"));
    rememberRelease(r("b", "p2", "stable"));
    expect(knownReleases().map((x) => x.id)).toEqual(["a", "b"]);
    expect(store.getItem(RELEASES_KEY)).toContain("\"b\"");
  });
  it("dedupes by id and keeps the newest data", () => {
    rememberRelease(r("a"));
    rememberRelease({ ...r("a"), stage: "stable" });
    expect(knownReleases()).toEqual([{ id: "a", projectId: "p1", version: "0.1.a", stage: "stable" }]);
  });
  it("filters by project", () => {
    rememberRelease(r("a", "p1"));
    rememberRelease(r("b", "p2"));
    expect(knownReleases("p2").map((x) => x.id)).toEqual(["b"]);
    expect(knownReleases("none")).toEqual([]);
  });
  it("ignores corrupt or malformed storage", () => {
    store.setItem(RELEASES_KEY, "{not json");
    expect(knownReleases()).toEqual([]);
    store.setItem(RELEASES_KEY, JSON.stringify([{ id: 1 }, r("ok"), "x", { ...r("bad"), stage: "alpha" }]));
    expect(knownReleases().map((x) => x.id)).toEqual(["ok"]);
    rememberRelease(r("new"));
    expect(knownReleases().map((x) => x.id)).toEqual(["ok", "new"]);
  });
  it("never throws when storage throws", () => {
    g.localStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("full"); } };
    expect(() => rememberRelease(r("a"))).not.toThrow();
    expect(knownReleases()).toEqual([]);
  });
  it("is safe without any storage (server)", () => {
    delete g.localStorage;
    expect(() => rememberRelease(r("a"))).not.toThrow();
    expect(knownReleases()).toEqual([]);
  });
});
