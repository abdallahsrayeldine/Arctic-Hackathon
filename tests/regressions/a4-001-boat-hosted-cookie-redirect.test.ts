import { describe, expect, it } from "vitest";
import { probeHosted } from "../../src/sandbox/hosted-probe";

// Real boat behaviour (seen 2026-12-03): GET hosted?_token=.. -> 302 + Set-Cookie _port_auth, then 200 only with the cookie.
const fakeBoat: typeof fetch = async (input, init) => {
  const u = new URL(String(input));
  const cookie = new Headers(init?.headers).get("cookie") ?? "";
  if (u.searchParams.has("_token")) {
    const h = new Headers({ location: "/" });
    h.append("set-cookie", "_port_auth=abc; Path=/; Secure; HttpOnly; Partitioned");
    return new Response(null, { status: 302, headers: h });
  }
  return cookie.includes("_port_auth=abc") ? new Response("<html>game</html>", { status: 200 }) : new Response("nope", { status: 404 });
};

describe("a4-001 boat hosted URL needs the cookie from the 302", () => {
  it("follows the redirect with the cookie and reaches the page", async () => {
    const r = await probeHosted("https://x-8080.on.boat.dev/?_token=t", fakeBoat);
    expect(r.status).toBe(200);
    expect(r.bytes).toBeGreaterThan(0);
    expect(r.xFrameOptions).toBeNull();
    expect(r.frameAncestors).toBe(false);
  });
  it("a cookie-less fetch would have seen 404 (the original smoke bug)", async () => {
    expect((await fakeBoat("https://x-8080.on.boat.dev/")).status).toBe(404);
  });
});
