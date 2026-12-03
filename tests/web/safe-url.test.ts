import { describe, expect, it } from "vitest";
import { safeCheckoutTarget, safeHttpUrl } from "../../src/web/safe-url";
import { parsePendingCheckout, playSandbox, resolveCheckoutUrl, demoUrl, DEMO_SLUG, localDemoUrl, isPersonaError, parseBackerAmount, suggestedBackerText, newestPublishedBeta } from "../../src/components/project/helpers";

describe("safeHttpUrl", () => {
  it("accepts absolute http(s) only", () => {
    expect(safeHttpUrl("https://example.com/a?b=1")).toBe("https://example.com/a?b=1");
    expect(safeHttpUrl("http://localhost:4001/x/")).toBe("http://localhost:4001/x/");
  });
  it("rejects everything else", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "/relative", "//evil.com", "ftp://x.com", "", "  ", null, undefined, 5, {}]) {
      expect(safeHttpUrl(bad)).toBeNull();
    }
  });
});

describe("safeCheckoutTarget", () => {
  it("accepts absolute http(s) and same-site paths", () => {
    expect(safeCheckoutTarget("https://checkout.example/pay")).toBe("https://checkout.example/pay");
    expect(safeCheckoutTarget("/checkout/success?fixture=1")).toBe("/checkout/success?fixture=1");
  });
  it("rejects protocol-relative, backslash, control chars, other schemes", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "/a\\b", "/\t/evil.com", "javascript:alert(1)", "evil.com", "", null, 1]) {
      expect(safeCheckoutTarget(bad)).toBeNull();
    }
  });
});

describe("resolveCheckoutUrl", () => {
  it("adds project and tier to the local success page", () => {
    expect(resolveCheckoutUrl("/checkout/success?fixture=1", "prj_1", "beta")).toBe("/checkout/success?fixture=1&p=prj_1&tier=beta");
  });
  it("rejects unsafe targets", () => {
    expect(resolveCheckoutUrl("//evil.com/x", "p", "backer")).toBeNull();
    expect(resolveCheckoutUrl("/\\evil.com", "p", "backer")).toBeNull();
  });
});

describe("demo urls", () => {
  it("only builds a slug url when a demo release is set", () => {
    expect(demoUrl(null)).toBeNull();
    expect(demoUrl("rel_1")).toBe(localDemoUrl());
    expect(localDemoUrl()).toMatch(new RegExp(`/${DEMO_SLUG}/$`));
  });
});

describe("playSandbox", () => {
  it("gives scripts only to mock, desktop and same-origin hosted frames", () => {
    expect(playSandbox("mock", "http://localhost:4001/snake2048/", "http://localhost:3000")).toBe("allow-scripts");
    expect(playSandbox("hosted", "http://localhost:3000/x", "http://localhost:3000")).toBe("allow-scripts");
  });
  it("keeps the permissive sandbox for cross-origin hosted only", () => {
    expect(playSandbox("hosted", "https://boat.example/s/1", "http://localhost:3000")).toContain("allow-same-origin");
    expect(playSandbox("hosted", "https://boat.example/s/1", null)).toContain("allow-same-origin");
  });
});

describe("parsePendingCheckout", () => {
  it("parses tier and pro records, tolerating old ones", () => {
    expect(parsePendingCheckout(JSON.stringify({ projectId: "p", tier: "premium", hadAccess: true, at: 5 }))).toEqual({ kind: "tier", projectId: "p", tier: "premium", hadAccess: true, at: 5 });
    expect(parsePendingCheckout(JSON.stringify({ kind: "pro", at: 9 }))).toEqual({ kind: "pro", at: 9 });
    expect(parsePendingCheckout("nope")).toBeNull();
    expect(parsePendingCheckout(null)).toBeNull();
    expect(parsePendingCheckout(JSON.stringify({ tier: "beta" }))).toBeNull();
  });
});

describe("persona error codes", () => {
  it("treats all auth style codes alike", () => {
    for (const c of ["unauthenticated", "unauthorized", "forbidden", "not_developer", "403"]) expect(isPersonaError(c)).toBe(true);
    for (const c of ["not_found", "network", "", null, undefined]) expect(isPersonaError(c)).toBe(false);
  });
});

describe("parseBackerAmount", () => {
  it("prefills the suggested amount and rejects below the minimum", () => {
    expect(suggestedBackerText()).toBe("10.00");
    expect(parseBackerAmount("10.00")).toEqual({ status: "ok", cents: 1000 });
    expect(parseBackerAmount("2,99").status).toBe("below_min");
    expect(parseBackerAmount("").status).toBe("invalid");
  });
});

describe("newestPublishedBeta with ProjectView.releases", () => {
  it("treats entries without a published flag as published", () => {
    expect(newestPublishedBeta([{ id: "a", version: "1.0.0", stage: "stable" }, { id: "b", version: "0.2.0", stage: "beta" }])?.id).toBe("b");
  });
});
