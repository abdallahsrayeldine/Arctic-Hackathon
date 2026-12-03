// There is no release-list route, so the UI remembers releases created in this browser.
// Documented workaround: the UI labels this "releases created in this browser".
export interface KnownRelease { id: string; projectId: string; version: string; stage: "beta" | "stable" }

export const RELEASES_KEY = "mergeyard.releases";

function storage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    const g = globalThis as { localStorage?: Storage };
    return g.localStorage ?? null;
  } catch {
    return null;
  }
}

const isKnown = (v: unknown): v is KnownRelease => {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return typeof o.id === "string" && typeof o.projectId === "string" && typeof o.version === "string" && (o.stage === "beta" || o.stage === "stable");
};

function readAll(): KnownRelease[] {
  try {
    const raw = storage()?.getItem(RELEASES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isKnown) : [];
  } catch {
    return [];
  }
}

/** Safe on the server and when storage is blocked or full. Dedupes by id (the newest write wins). */
export function rememberRelease(r: KnownRelease): void {
  try {
    const s = storage();
    if (!s) return;
    const next = [...readAll().filter((x) => x.id !== r.id), { id: r.id, projectId: r.projectId, version: r.version, stage: r.stage }];
    s.setItem(RELEASES_KEY, JSON.stringify(next));
  } catch {
    // storage unavailable: the workaround simply does not remember
  }
}

/** Oldest first; optionally only one project's releases. */
export function knownReleases(projectId?: string): KnownRelease[] {
  const all = readAll();
  return projectId === undefined ? all : all.filter((r) => r.projectId === projectId);
}
