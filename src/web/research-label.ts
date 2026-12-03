/** Honest source label for a research result (Pulse, Radar, Developer Finder). Pure, no I/O. */
type NotedItem = { note?: string };

export type ResearchSource = "none" | "mock" | "keenable";

export function researchSource(items: readonly NotedItem[] | null | undefined): ResearchSource {
  if (!items || items.length === 0) return "none";
  return items.some((i) => /mock/i.test(i.note ?? "")) ? "mock" : "keenable";
}

export function researchLabel(items: readonly NotedItem[] | null | undefined): string {
  const s = researchSource(items);
  if (s === "mock") return "Mock data (Keenable key not used)";
  if (s === "keenable") return "Keenable web research";
  return "No results yet";
}

/** Radar verdict wording: only "similar found" / "no close match found" (never "never done"). */
export function radarVerdict(items: readonly NotedItem[], mockRun: boolean): string {
  if (items.length > 0) return "similar found";
  return mockRun ? "no close match found in mock data" : "no close match found";
}

/** Whether a research result has anything to date-stamp; an empty cached result carries an epoch date (1970) that must not be shown. */
export function hasResearchResults(items: readonly NotedItem[] | null | undefined): boolean {
  return !!items && items.length > 0;
}
