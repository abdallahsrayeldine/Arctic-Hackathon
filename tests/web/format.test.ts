import { describe, expect, it } from "vitest";
import { commissionCents, formatMoney, formatPercent, parseEurosToCents, progressPercent, splitExample, splitStatusLabel } from "../../src/web/format";

describe("format", () => {
  it("formats money in cents", () => {
    expect(formatMoney(1000)).toBe("€10.00");
    expect(formatMoney(300)).toBe("€3.00");
    expect(formatMoney(5)).toBe("€0.05");
    expect(formatMoney(0)).toBe("€0.00");
    expect(formatMoney(-250)).toBe("-€2.50");
    expect(formatMoney(2900)).toBe("€29.00");
  });
  it("formats percent", () => expect(formatPercent(10)).toBe("10%"));
  it("parses euros", () => {
    expect(parseEurosToCents("10")).toBe(1000);
    expect(parseEurosToCents("10.5")).toBe(1050);
    expect(parseEurosToCents("10,50")).toBe(1050);
    expect(parseEurosToCents(" 3 ")).toBe(300);
    expect(parseEurosToCents("0.29")).toBe(29);
    expect(parseEurosToCents("1.005")).toBeNull();
    for (const bad of ["", "abc", "0", "-5", "1e3", "1.2.3"]) expect(parseEurosToCents(bad)).toBeNull();
  });
  it("computes commission with rounding", () => {
    expect(commissionCents(1000, 10)).toBe(100);
    expect(commissionCents(300, 5)).toBe(15);
    expect(commissionCents(333, 10)).toBe(33);
    expect(commissionCents(335, 10)).toBe(34);
    expect(splitExample(1000, 7)).toEqual({ commissionCents: 70, developerCents: 930 });
    expect(splitExample(333, 10)).toEqual({ commissionCents: 33, developerCents: 300 });
  });
  it("clamps progress", () => {
    expect(progressPercent(25, 100)).toBe(25);
    expect(progressPercent(500, 100)).toBe(100);
    expect(progressPercent(-5, 100)).toBe(0);
    expect(progressPercent(5, 0)).toBe(0);
    expect(progressPercent(5, -1)).toBe(0);
  });
  it("labels split status", () => {
    expect(splitStatusLabel("split")).toBe("split by CREEM");
    expect(splitStatusLabel("calculated")).toBe("calculated, not yet split");
    expect(splitStatusLabel("missing")).toBe("no split yet");
    expect(splitStatusLabel("weird")).toBe("weird");
  });
});
