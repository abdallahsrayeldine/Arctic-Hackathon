import { describe, expect, it } from "vitest";
import { newestPublishedBeta } from "../../src/components/project/helpers";

const r = (id: string, version: string, stage: string, published: boolean) => ({ id, version, stage, published });

describe("newestPublishedBeta", () => {
  it("returns null for an empty list", () => expect(newestPublishedBeta([])).toBeNull());
  it("ignores stable and unpublished releases", () => {
    expect(newestPublishedBeta([r("a", "2.0.0", "stable", true), r("b", "1.1.0", "beta", false)])).toBeNull();
  });
  it("picks the highest version among published betas", () => {
    expect(newestPublishedBeta([r("a", "0.9.0", "beta", true), r("b", "0.10.0", "beta", true), r("c", "0.2.0", "beta", true)])?.id).toBe("b");
  });
});
