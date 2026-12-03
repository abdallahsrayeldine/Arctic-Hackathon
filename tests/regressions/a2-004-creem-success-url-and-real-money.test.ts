// H-A2-004: the UI was built against fixtures before Agent 3's routes existed and guessed the wrong contract.
// A3's success URLs are /checkout/success?projectId=..&tier=.. and /checkout/success?pro=1 (the page read ?p= and ?kind=pro),
// the server ignores a client-sent amount (CREEM's pay-what-you-want page sets it), and a missing money route must never be
// answered with a fake store or checkout.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { api, setApiDeps } from "../../src/web/api";

afterEach(() => setApiDeps());

describe("H-A2-004 UI matches Agent 3's real CREEM contract", () => {
  const page = readFileSync("src/app/checkout/success/page.tsx", "utf8");
  it("success page reads projectId and pro=1 as sent by the server", () => {
    expect(page).toContain('sp.get("projectId")');
    expect(page).toContain('sp.get("pro") === "1"');
  });
  it("checkout sends only projectId and tier (no client price)", async () => {
    const calls: { url: string; body: unknown }[] = [];
    const f = (async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
      return new Response(JSON.stringify({ ok: true, data: { checkoutUrl: "https://creem.io/test/checkout/x" } }), { status: 200 });
    }) as typeof fetch;
    setApiDeps({ fetch: f });
    await api.checkout({ projectId: "p_1", tier: "backer" });
    expect(calls[0].body).toEqual({ projectId: "p_1", tier: "backer" });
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
