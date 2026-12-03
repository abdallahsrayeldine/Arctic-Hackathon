// Owner: Agent 4. Keenable HTTP client (live, public fallback, mock). Never logs or returns the key.
import { apiKey as envKey, mode as envMode } from "./env";
import type { FetchFn, FetchedPage, KeenableClient, SearchResult } from "./keenable";

const BASE = "https://api.keenable.ai/v1";
const PUBLIC_CHUNK = 10;
const LIVE_CHUNK = 20;

export interface KeenableOptions { fetch?: FetchFn; apiKey?: string; mode?: "live" | "mock" }

export function createMockKeenableClient(): KeenableClient {
  return {
    mode: "mock",
    async search(query, opts) {
      const n = Math.min(opts?.maxResults ?? 3, 3);
      const slug = encodeURIComponent(query.toLowerCase().replace(/\s+/g, "-"));
      return Array.from({ length: n }, (_, i): SearchResult => ({
        title: `[MOCK] Result ${i + 1} for "${query}"`,
        url: `https://example.com/mock/${slug}/${i + 1}`,
        snippet: `Mock snippet ${i + 1}. Not a real source.`,
      }));
    },
    async fetchPages(urls) {
      return [...new Set(urls)].map((url): FetchedPage => ({ url, title: "[MOCK] page", content: `Mock content for ${url}. Not a real page.` }));
    },
  };
}

export function createKeenableClient(opts: KeenableOptions = {}): KeenableClient {
  const m = opts.mode ?? envMode("keenable");
  if (m === "mock") return createMockKeenableClient();
  const key = opts.apiKey ?? envKey("keenable");
  const doFetch: FetchFn = opts.fetch ?? ((...a) => globalThis.fetch(...a));
  const isPublic = !key;
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (isPublic) headers["X-Keenable-Title"] = "Mergeyard";
  else headers["X-API-Key"] = key;
  const suffix = isPublic ? "/public" : "";

  async function post(path: string, body: unknown): Promise<any> {
    for (let attempt = 0; ; attempt++) {
      const res = await doFetch(`${BASE}${path}${suffix}`, { method: "POST", headers, body: JSON.stringify(body) });
      if (res.status === 429 && attempt === 0) {
        const j: any = await res.json().catch(() => ({}));
        const secs = Math.min(Math.max(Number(j?.retry_after_seconds) || 0, 0), 2);
        await new Promise((r) => setTimeout(r, secs * 1000));
        continue;
      }
      if (res.status !== 200) throw new Error(`Keenable ${path} failed with HTTP ${res.status}`);
      return res.json();
    }
  }

  return {
    mode: "live",
    async search(query, o) {
      const body: Record<string, unknown> = {
        query,
        max_results: Math.min(Math.max(o?.maxResults ?? 10, 1), 50),
        snippet_max_length: 500,
      };
      if (o?.publishedAfter) body.published_after = o.publishedAfter;
      const j = await post("/search", body);
      return (j?.results ?? []) as SearchResult[];
    },
    async fetchPages(urls, o) {
      const uniq = [...new Set(urls)];
      const size = isPublic ? PUBLIC_CHUNK : LIVE_CHUNK;
      const out: FetchedPage[] = [];
      for (let i = 0; i < uniq.length; i += size) {
        const j = await post("/fetch", {
          urls: uniq.slice(i, i + size),
          content: { max_chars: o?.maxChars ?? 8000 },
          retrieval: { max_age_hours: 24 },
        });
        for (const r of j?.results ?? []) {
          if (r && !r.error && typeof r.content === "string") out.push({ url: r.url, content: r.content, ...(r.title ? { title: r.title } : {}) });
        }
      }
      return out;
    },
  };
}
