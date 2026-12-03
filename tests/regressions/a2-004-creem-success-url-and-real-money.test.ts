// H-A2-004: the UI was built against fixtures before Agent 3's routes existed and guessed the wrong contract.
// A3's success URLs are /checkout/success?projectId=..&tier=.. and /checkout/success?pro=1 (the page read ?p= and ?kind=pro),
// the backer amount is now a contract field (Body.checkout.amountCents, min PRICES.backerMin) that the route passes to CREEM as the custom price, and a missing money route must never be
// answered with a fake store or checkout.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { api, setApiDeps } from "../../src/web/api";
import { PRICES } from "../../src/contracts/rules";
import { isPersonaError, parseBackerAmount, PERSONA_HINT, suggestedBackerText } from "../../src/components/project/helpers";

afterEach(() => setApiDeps());

describe("H-A2-004 UI matches Agent 3's real CREEM contract", () => {
  const page = readFileSync("src/app/checkout/success/page.tsx", "utf8");
  it("success page reads projectId and pro=1 as sent by the server", () => {
    expect(page).toContain('sp.get("projectId")');
    expect(page).toContain('sp.get("pro") === "1"');
  });
  it("checkout sends {projectId, tier} for beta/premium and {projectId, tier, amountCents} for backer", async () => {
    const calls: { url: string; body: unknown }[] = [];
    const f = (async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
      return new Response(JSON.stringify({ ok: true, data: { checkoutUrl: "https://creem.io/test/checkout/x" } }), { status: 200 });
    }) as typeof fetch;
    setApiDeps({ fetch: f });
    await api.checkout({ projectId: "p_1", tier: "beta" });
    await api.checkout({ projectId: "p_1", tier: "premium" });
    await api.checkout({ projectId: "p_1", tier: "backer", amountCents: 2500 });
    expect(calls[0].body).toEqual({ projectId: "p_1", tier: "beta" });
    expect(calls[1].body).toEqual({ projectId: "p_1", tier: "premium" });
    expect(calls[2].body).toEqual({ projectId: "p_1", tier: "backer", amountCents: 2500 });
  });
  it("the backer card sends amountCents for backer only and the amount parser enforces the minimum", () => {
    const funding = readFileSync("src/components/project/Funding.tsx", "utf8");
    expect(funding).toContain('checkout.go("backer", chosenCents)');
    expect(funding).toContain('tier === "backer" && amountCents !== undefined');
    expect(parseBackerAmount(suggestedBackerText())).toEqual({ status: "ok", cents: PRICES.backerSuggested });
    expect(parseBackerAmount("2.99").status).toBe("below_min");
    expect(parseBackerAmount("3").status).toBe("ok");
    expect(parseBackerAmount("abc").status).toBe("invalid");
  });
  it("the success page stops polling on every persona error code and shows the persona hint", () => {
    for (const c of ["unauthenticated", "unauthorized", "forbidden", "not_developer"]) expect(isPersonaError(c)).toBe(true);
    expect(isPersonaError("not_found")).toBe(false);
    expect(page.match(/isPersonaError\(r\.error\.code\)/g)?.length).toBe(2);
    expect(PERSONA_HINT).toBe("Pick the matching persona (Dev for Pro, the buyer for a project) and reload.");
  });
  it("the claim token message is true: issued, not shown, never claimed to be held on the server", () => {
    const sp = readFileSync("src/components/developer/StoreAndPlan.tsx", "utf8");
    const ob = readFileSync("src/app/developer/onboard/page.tsx", "utf8");
    for (const src of [sp, ob]) {
      expect(src).toContain("A claim token was issued for this store. It is not shown on this page.");
      expect(src).not.toMatch(/held on the server|stored on the server/);
    }
  });
  it("a missing money route is an error, never a fake store or checkout", async () => {
    const f = (async () => new Response("<html>404</html>", { status: 404 })) as typeof fetch;
    setApiDeps({ fetch: f });
    const r = await api.createStore({ commissionPercent: 10, consent: true });
    expect(r.ok).toBe(false);
    expect("fixture" in r).toBe(false);
    const c = await api.checkout({ projectId: "p", tier: "backer" });
    expect(c.ok).toBe(false);
  });
});
