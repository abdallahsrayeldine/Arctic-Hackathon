// Owner: Agent 4. boat hosted URLs answer 302 + a Set-Cookie (_port_auth) and only then serve the page.
// A plain fetch() that follows redirects without a cookie jar lands on a 404. This follows hops with cookies.
export interface HostedProbe { status: number; xFrameOptions: string | null; frameAncestors: boolean; bytes: number }
export async function probeHosted(url: string, f: typeof fetch = fetch, maxHops = 5): Promise<HostedProbe> {
  let cur = url;
  const jar = new Map<string, string>();
  for (let hop = 0; hop <= maxHops; hop++) {
    const r = await f(cur, { redirect: "manual", headers: jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {} });
    for (const c of r.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1));
    }
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc) { cur = new URL(loc, cur).toString(); continue; }
    return {
      status: r.status,
      xFrameOptions: r.headers.get("x-frame-options"),
      frameAncestors: /frame-ancestors/i.test(r.headers.get("content-security-policy") ?? ""),
      bytes: (await r.text()).length,
    };
  }
  throw new Error("hosted probe: too many redirects");
}
