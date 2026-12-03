import { describe, expect, it } from "vitest";
import type { ProjectView } from "../../src/contracts/api";
import { newestPublishedBeta } from "../../src/components/project/helpers";

type Rel = NonNullable<ProjectView["releases"]>[number];
const r = (id: string, version: string, stage: "beta" | "stable"): Rel => ({ id, version, stage });
// ProjectView.releases lists published releases only, so the card marks each one published.
const pick = (list: Rel[]) => newestPublishedBeta(list.map((x) => ({ ...x, published: true })));

describe("newestPublishedBeta over ProjectView.releases", () => {
  it("returns null for an empty list", () => expect(pick([])).toBeNull());
  it("ignores stable releases", () => {
    expect(pick([r("a", "2.0.0", "stable")])).toBeNull();
  });
  it("picks the highest version among betas", () => {
    expect(pick([r("a", "0.9.0", "beta"), r("b", "0.10.0", "beta"), r("c", "0.2.0", "beta")])?.id).toBe("b");
  });
  it("still skips an unpublished release if one ever appears", () => {
    expect(newestPublishedBeta([{ id: "x", version: "9.0.0", stage: "beta", published: false }])).toBeNull();
  });
});
