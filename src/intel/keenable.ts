// Owner: Agent 4. Keenable client interface; fetch is injected so tests never touch the network.
export interface SearchResult { title: string; url: string; snippet?: string; published_at?: string }
export interface FetchedPage { url: string; content: string; title?: string }
export interface KeenableClient {
  readonly mode: "live" | "mock";
  search(query: string, opts?: { maxResults?: number; publishedAfter?: string }): Promise<SearchResult[]>;
  /** Pages that failed individually are omitted. */
  fetchPages(urls: string[], opts?: { maxChars?: number }): Promise<FetchedPage[]>;
}
export type FetchFn = typeof fetch;
