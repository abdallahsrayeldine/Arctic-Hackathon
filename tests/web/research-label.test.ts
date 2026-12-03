import { describe, expect, it } from "vitest";
import { radarVerdict, researchLabel, researchSource } from "../../src/web/research-label";

describe("research-label", () => {
  it("says no results yet for empty or missing items", () => {
    expect(researchLabel([])).toBe("No results yet");
    expect(researchLabel(undefined)).toBe("No results yet");
    expect(researchSource(null)).toBe("none");
  });
  it("says Keenable only when items exist and none is mock", () => {
    expect(researchLabel([{ note: "from a blog" }, {}])).toBe("Keenable web research");
  });
  it("flags mock data case-insensitively if any item is mock", () => {
    expect(researchLabel([{}, { note: "Mock data: no key" }])).toBe("Mock data (Keenable key not used)");
    expect(researchSource([{ note: "[MOCK] sample" }])).toBe("mock");
  });
  it("keeps radar wording limited and honest for mock data", () => {
    expect(radarVerdict([{}], false)).toBe("similar found");
    expect(radarVerdict([], false)).toBe("no close match found");
    expect(radarVerdict([], true)).toBe("no close match found in mock data");
  });
});
