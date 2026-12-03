// Owner: Agent 4. Developer Finder (free): platform developers first, then public GitHub repos via Keenable. No emails are read or returned.
import type { CoreService } from "../contracts/core";
import type { ResearchView } from "../contracts/api";
import type { KeenableClient } from "./keenable";

const MAX_PLATFORM = 5;
const MAX_REPOS = 5;
const EMAIL = /[^\s<>()"']+@[^\s<>()"']+\.[a-z]{2,}/gi;
const clean = (s: string, n: number) => s.replace(EMAIL, "").replace(/\s+/g, " ").trim().slice(0, n);

/** Only plain https://github.com/<owner>/<repo> links; nothing else is shown as a source. */
export function repoLink(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.hostname !== "github.com") return null;
    const [owner, repo] = u.pathname.split("/").filter(Boolean);
    return owner && repo ? `https://github.com/${owner}/${repo}` : null;
  } catch { return null; }
}

export async function runFinder(args: { query: string; keenable: KeenableClient; core: CoreService }): Promise<ResearchView> {
  const { keenable, core } = args;
  const query = clean(args.query, 120);
  const mock = keenable.mode === "mock";
  const items: ResearchView["items"] = [];

  const devs = core.searchDevelopers ? await core.searchDevelopers(query).catch(() => []) : [];
  for (const d of devs.slice(0, MAX_PLATFORM)) {
    items.push({ group: "developers", text: clean(`${d.name} - ${d.bio}`, 300), sources: d.profileUrl ? [d.profileUrl] : [] });
  }
  try {
    const hits = await keenable.search(`${query} github open source repository`, { maxResults: 10 });
    const seen = new Set<string>();
    for (const h of hits) {
      const link = repoLink(h.url);
      if (!link || seen.has(link.toLowerCase())) continue;
      seen.add(link.toLowerCase());
      items.push({ group: "developers", text: clean(`${h.title}${h.snippet ? ` - ${h.snippet}` : ""}`, 300), sources: [link], note: mock ? "mock data" : "public repository, not a platform developer" });
      if (seen.size >= MAX_REPOS) break;
    }
  } catch { /* platform developers still count */ }
  return { items, cached: false, generatedAt: new Date().toISOString() };
}
