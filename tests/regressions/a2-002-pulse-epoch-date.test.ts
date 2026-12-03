// H-A2-002: GET /api/ideas/:id/pulse with nothing researched returns items [] and generatedAt = 1970-01-01.
// The Pulse panel printed "Generated 01/01/1970" with a "cached" badge. An empty result must not be date-stamped.
import { describe, expect, it } from "vitest";
import { hasResearchResults } from "../../src/web/research-label";

describe("H-A2-002 empty research is not date-stamped", () => {
  it("is false for the real empty response", () => {
    const real = { items: [] as { note?: string }[], cached: true, generatedAt: "1970-01-01T00:00:00.000Z" };
    expect(hasResearchResults(real.items)).toBe(false);
  });
  it("is false for missing data and true when there are items", () => {
    expect(hasResearchResults(null)).toBe(false);
    expect(hasResearchResults(undefined)).toBe(false);
    expect(hasResearchResults([{ note: "mock data" }])).toBe(true);
  });
});
