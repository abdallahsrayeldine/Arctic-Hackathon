// Owner: Agent 4. Idea Radar: for each idea, a novelty check against Keenable. No model, so no unsourced claims.
import type { CoreService } from "../contracts/core";
import type { ResearchView } from "../contracts/api";
import type { KeenableClient } from "./keenable";

export class RadarError extends Error {
  constructor(public code: "quota" | "unavailable" | "upstream", message: string) { super(message); this.name = "RadarError"; }
}

export const SIMILAR = "similar found";
export const NO_MATCH = "no close match found";
const MAX_IDEAS = 8;
const MAX_LINKS = 3;

/** "Snake x 2048" -> ["Snake","2048"]; null when the title is not a combination. */
export function splitIdea(title: string): [string, string] | null {
  const parts = title.split(/\s+(?:x|×|meets|\+)\s+|\s*\+\s*/i).map((s) => s.trim()).filter(Boolean);
  return parts.length === 2 ? [parts[0], parts[1]] : null;
}

const norm = (u: string) => u.trim().replace(/\/+$/, "");

export async function runRadar(args: { communityId: string; keenable: KeenableClient; core: CoreService; developerId: string }): Promise<ResearchView> {
  const { communityId, keenable, core, developerId } = args;
  if (!core.listIdeas) throw new RadarError("unavailable", "Idea Radar is not available yet (listing ideas is not implemented)");
  const mock = keenable.mode === "mock";
  const key = `${mock ? "radar-mock" : "radar"}:${communityId}`;
  const cache = await core.getResearch(key);
  const cached = () => (cache ? { items: (cache.json as any).items, cached: true, generatedAt: (cache.json as any).generatedAt } as ResearchView : null);

  const ideas = (await core.listIdeas(communityId)).slice(0, MAX_IDEAS);
  // Nothing to check (typo, empty community): no charge and no cache row.
  if (!ideas.length) return { items: [], cached: false, generatedAt: new Date().toISOString() };
  const q = await core.consumeQuota(developerId, "research", 1);
  if (!q.ok) throw new RadarError("quota", "Research quota used up for this month");
  try {
    const items: ResearchView["items"] = [];
    for (const idea of ideas) {
      const ab = splitIdea(idea.title);
      const queries = ab ? [`${ab[0]} meets ${ab[1]} game`, `${ab[0]} ${ab[1]} mashup`] : [`${idea.title} game`];
      const all = (await Promise.all(queries.map((s) => keenable.search(s, { maxResults: 5 })))).flat();
      // A hit counts as similar only when its title or snippet names every part of the idea (both games, or the whole title).
      const parts = (ab ?? [idea.title]).map((x) => x.toLowerCase());
      const hits = all.filter((h) => { const text = `${h.title} ${h.snippet ?? ""}`.toLowerCase(); return parts.every((part) => text.includes(part)); });
      const seen = new Set<string>();
      const links: string[] = [];
      for (const h of hits) { const n = norm(h.url); if (!seen.has(n)) { seen.add(n); links.push(h.url); } }
      const label = idea.title;
      items.push({
        group: "ideas",
        text: `${label}: ${links.length ? SIMILAR : NO_MATCH}${mock ? " (mock)" : ""}`,
        sources: links.slice(0, MAX_LINKS),
        ...(mock ? { note: "mock data" } : {}),
      });
    }
    const generatedAt = new Date().toISOString();
    await core.saveResearch({ key, type: "radar", json: { items, generatedAt }, sources: Array.from(new Set(items.flatMap((i) => i.sources))) });
    return { items, cached: false, generatedAt };
  } catch (e) {
    await core.refundQuota(developerId, "research", 1).catch(() => {});
    const c = cached();
    if (c) return c;
    throw new RadarError("upstream", "Radar research failed");
  }
}
