import { describe, it, expect } from "vitest";
import { createKeenableClient } from "../../src/intel/keenable-client";

const KEY = "kn_secret_key_123";
type Call = { url: string; init: RequestInit; body: any; headers: Record<string, string> };

function mkFetch(responses: Array<{ status?: number; json: unknown }>) {
  const calls: Call[] = [];
  let i = 0;
  const f = (async (url: any, init: RequestInit) => {
    calls.push({ url: String(url), init, body: JSON.parse(String(init.body)), headers: init.headers as Record<string, string> });
    const r = responses[Math.min(i++, responses.length - 1)];
    return new Response(JSON.stringify(r.json), { status: r.status ?? 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe("keenable client", () => {
  it("live search: URL, header, body", async () => {
    const { f, calls } = mkFetch([{ json: { results: [{ title: "t", url: "https://a.com" }] } }]);
    const c = createKeenableClient({ fetch: f, apiKey: KEY, mode: "live" });
    const r = await c.search("snake", { maxResults: 5, publishedAfter: "365d" });
    expect(r).toEqual([{ title: "t", url: "https://a.com" }]);
    expect(calls[0].url).toBe("https://api.keenable.ai/v1/search");
    expect(calls[0].headers["X-API-Key"]).toBe(KEY);
    expect(calls[0].body).toEqual({ query: "snake", max_results: 5, published_after: "365d", snippet_max_length: 500 });
  });

  it("no key uses public endpoints with title header", async () => {
    const { f, calls } = mkFetch([{ json: { results: [] } }]);
    const c = createKeenableClient({ fetch: f, apiKey: "", mode: "live" });
    await c.search("x");
    expect(calls[0].url).toBe("https://api.keenable.ai/v1/search/public");
    expect(calls[0].headers["X-Keenable-Title"]).toBe("Mergeyard");
    expect(calls[0].headers["X-API-Key"]).toBeUndefined();
  });

  it("fetchPages omits failed pages and keeps order", async () => {
    const { f, calls } = mkFetch([{ json: { results: [
      { url: "https://a.com", content: "A", title: "TA" },
      { url: "https://b.com", error: { status: 404, code: "not_found" } },
      { url: "https://c.com", content: "C" },
    ] } }]);
    const c = createKeenableClient({ fetch: f, apiKey: KEY, mode: "live" });
    const r = await c.fetchPages(["https://a.com", "https://b.com", "https://c.com", "https://a.com"], { maxChars: 1000 });
    expect(r.map((p) => p.url)).toEqual(["https://a.com", "https://c.com"]);
    expect(calls[0].url).toBe("https://api.keenable.ai/v1/fetch");
    expect(calls[0].body.urls).toEqual(["https://a.com", "https://b.com", "https://c.com"]);
    expect(calls[0].body.content).toEqual({ max_chars: 1000 });
    expect(calls[0].body.retrieval).toBeDefined();
  });

  it("public fetch chunks to 10 urls", async () => {
    const { f, calls } = mkFetch([{ json: { results: [] } }]);
    const c = createKeenableClient({ fetch: f, apiKey: "", mode: "live" });
    await c.fetchPages(Array.from({ length: 23 }, (_, i) => `https://e.com/${i}`));
    expect(calls.map((x) => x.body.urls.length)).toEqual([10, 10, 3]);
    expect(calls[0].url).toBe("https://api.keenable.ai/v1/fetch/public");
  });

  it("retries once on 429", async () => {
    const { f, calls } = mkFetch([
      { status: 429, json: { retry_after_seconds: 0 } },
      { json: { results: [{ title: "ok", url: "https://a.com" }] } },
    ]);
    const c = createKeenableClient({ fetch: f, apiKey: KEY, mode: "live" });
    expect(await c.search("q")).toHaveLength(1);
    expect(calls).toHaveLength(2);
  });

  it("error message never contains the key", async () => {
    const { f } = mkFetch([{ status: 500, json: { error: "boom" } }]);
    const c = createKeenableClient({ fetch: f, apiKey: KEY, mode: "live" });
    const err = await c.search("q").catch((e) => e as Error);
    expect(err).toBeInstanceOf(Error);
    expect(String((err as Error).message)).toContain("500");
    expect(String((err as Error).message)).not.toContain(KEY);
  });

  it("mock mode is deterministic and labelled, no fetch", async () => {
    const c = createKeenableClient({ mode: "mock" });
    expect(c.mode).toBe("mock");
    const a = await c.search("snake");
    expect(a).toEqual(await c.search("snake"));
    expect(a.length).toBeGreaterThan(0);
    expect(a.every((r) => r.url.includes("example.com") && /mock/i.test(r.title))).toBe(true);
    const p = await c.fetchPages(["https://example.com/x"]);
    expect(p[0].url).toBe("https://example.com/x");
    expect(p[0].content).toMatch(/mock/i);
  });
});
