// Typed client for the Mergeyard HTTP API. UI code only talks to this file.
import type { z } from "zod";
import type { ApiResult, Body, CheckoutView, DashboardView, IdeaView, PlayView, ProjectView, ReleaseView, ResearchView } from "../contracts/api";
import type { User } from "../contracts/types";
import { fixtures } from "./fixtures";

export type WebResult<T> = ApiResult<T> & { fixture?: boolean };
export interface ApiDeps { fetch?: typeof fetch; fixtures?: boolean }

// Shapes mirror the real A1 services (src/core/services/*). Fields marked optional are either
// absent on some routes or only present in the real API; fixtures fill all of them.
export type CommunityItem = { id: string; name: string; description: string; kind?: string; creatorId?: string; createdAt?: string; ideaCount?: number; [k: string]: unknown };
export type CommentItem = { id: string; body: string; userId?: string; userName?: string; /** @deprecated the real API sends userName */ authorName?: string; createdAt?: string; [k: string]: unknown };
export type FeedItem = { id?: string; projectId?: string; projectName?: string; type?: string; title?: string; url?: string | null; createdAt?: string; [k: string]: unknown };
export type DevlogItem = { id: string; title: string; body: string; visibility: "public" | "backers"; projectId?: string; createdAt?: string; locked?: boolean; [k: string]: unknown };
export type JamEntryItem = { projectId: string; projectName?: string; votes?: number; voted?: boolean; [k: string]: unknown };
export type JamStatus = "upcoming" | "open" | "ended";
export type JamItem = { id: string; communityId: string; theme: string; startsAt: string; endsAt: string; status?: JamStatus; entryCount?: number; entries?: JamEntryItem[]; [k: string]: unknown };
export type RewardItem = ProjectView["rewards"][number];
export type GoalItem = ProjectView["goal"];
export type StoreResult = { splitStatus: "split" | "calculated" | "missing"; claimUrl: string | null; claimToken: string | null };

let overrideDeps: ApiDeps | undefined;
/** Test hook: override default deps for api.* methods. Call with no args to reset. */
export function setApiDeps(deps?: ApiDeps): void {
  overrideDeps = deps;
}

function isEnvelope(v: unknown): v is ApiResult<unknown> {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  if (o.ok === true) return "data" in o;
  if (o.ok === false) {
    const e = o.error as Record<string, unknown> | undefined;
    return !!e && typeof e.code === "string" && typeof e.message === "string";
  }
  return false;
}

export async function request<T>(
  path: string,
  opts: { method?: "GET" | "POST"; body?: unknown; fixture?: () => T } = {},
  deps: ApiDeps = {},
): Promise<WebResult<T>> {
  const d = { ...overrideDeps, ...deps };
  const doFetch = d.fetch ?? globalThis.fetch;
  const useFixtures = d.fixtures ?? (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_FIXTURES === "1");
  const method = opts.method ?? "GET";
  const fallback = (code: "network" | "bad_response", message: string): WebResult<T> =>
    useFixtures && opts.fixture
      ? { ok: true, data: opts.fixture(), fixture: true }
      : { ok: false, error: { code, message } };
  let res: Response;
  try {
    res = await doFetch(path, {
      method,
      credentials: "same-origin",
      headers: opts.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e) {
    return fallback("network", e instanceof Error ? e.message : "Network error");
  }
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return fallback("bad_response", `Unexpected response (${res.status}) from ${path}`);
  }
  if (!isEnvelope(json)) return fallback("bad_response", `Unexpected response (${res.status}) from ${path}`);
  return json as WebResult<T>;
}

const get = <T>(path: string, fixture?: () => T) => request<T>(path, { fixture });
const post = <T>(path: string, body?: unknown, fixture?: () => T) => request<T>(path, { method: "POST", body: body ?? {}, fixture });
const q = (params: Record<string, string | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) s.set(k, v);
  const out = s.toString();
  return out ? `?${out}` : "";
};
const id = encodeURIComponent;

export const api = {
  listPersonas: () => get<User[]>("/api/session?list=1", fixtures.personas),
  currentUser: () => get<User>("/api/session", fixtures.currentUser),
  setPersona: (userId: string) => post<User>("/api/session", { userId }, () => fixtures.personaById(userId)),

  communities: () => get<CommunityItem[]>("/api/communities", fixtures.communities),
  createCommunity: (b: { name: string; description: string }) => post<CommunityItem>("/api/communities", b, () => fixtures.createdCommunity(b)),

  ideas: (communityId: string) => get<IdeaView[]>(`/api/ideas${q({ communityId })}`, () => fixtures.ideas(communityId)),
  createIdea: (b: z.infer<typeof Body.idea>) => post<IdeaView>("/api/ideas", b, () => fixtures.createdIdea(b)),
  vote: (ideaId: string) => post<IdeaView>(`/api/ideas/${id(ideaId)}/vote`, {}, () => fixtures.votedIdea(ideaId)),
  comments: (ideaId: string) => get<CommentItem[]>(`/api/ideas/${id(ideaId)}/comments`, fixtures.comments),
  addComment: (ideaId: string, body: string) => post<CommentItem>(`/api/ideas/${id(ideaId)}/comments`, { body }, () => fixtures.createdComment(body)),

  projects: (opts: { communityId?: string; mine?: boolean } = {}) =>
    get<ProjectView[]>(`/api/projects${q({ communityId: opts.communityId, mine: opts.mine ? "1" : undefined })}`, fixtures.projects),
  project: (projectId: string) => get<ProjectView>(`/api/projects/${id(projectId)}`, fixtures.project),
  createProject: (b: z.infer<typeof Body.project>) => post<ProjectView>("/api/projects", b, () => fixtures.createdProject(b)),
  follow: (projectId: string) => post<{ following: boolean }>(`/api/projects/${id(projectId)}/follow`, {}, () => ({ following: true })),
  feed: () => get<FeedItem[]>("/api/feed", fixtures.feed),
  rewards: (projectId: string) => get<RewardItem[]>(`/api/projects/${id(projectId)}/rewards`, () => fixtures.project().rewards),
  goal: (projectId: string) => get<GoalItem>(`/api/projects/${id(projectId)}/goal`, () => fixtures.project().goal),
  devlogs: (projectId: string) => get<DevlogItem[]>(`/api/projects/${id(projectId)}/devlogs`, fixtures.devlogs),
  createDevlog: (projectId: string, b: z.infer<typeof Body.devlog>) =>
    post<DevlogItem>(`/api/projects/${id(projectId)}/devlogs`, b, () => fixtures.createdDevlog(b)),
  createReward: (projectId: string, b: z.infer<typeof Body.reward>) => post<unknown>(`/api/projects/${id(projectId)}/rewards`, b, () => ({ ...b, id: "r_fixture" })),
  setGoal: (projectId: string, b: z.infer<typeof Body.goal>) => post<unknown>(`/api/projects/${id(projectId)}/goal`, b, () => ({ ...b })),

  me: () => get<DashboardView>("/api/me", fixtures.dashboard),

  jams: (communityId?: string) => get<JamItem[]>(`/api/jams${q({ communityId })}`, fixtures.jams),
  createJam: (b: { communityId: string; theme: string; startsAt: string; endsAt: string }) => post<JamItem>("/api/jams", b, () => fixtures.createdJam(b)),
  /** Entries of one jam, sorted by votes (GET /api/jams/[id]/entries). */
  jamEntries: (jamId: string) => get<JamEntryItem[]>(`/api/jams/${id(jamId)}/entries`, fixtures.jamEntries),
  enterJam: (jamId: string, projectId: string) => post<JamEntryItem>(`/api/jams/${id(jamId)}/entries`, { projectId }, () => ({ projectId, projectName: "Snake 2048", votes: 0 })),
  voteJam: (jamId: string, projectId: string) => post<JamEntryItem>(`/api/jams/${id(jamId)}/vote`, { projectId }, () => ({ projectId, votes: 1 })),

  // Commerce (A3). May be absent on main: fixtures keep the demo flow clickable.
  createStore: (b: { commissionPercent: number; consent: true }) => post<StoreResult>("/api/developers/store", b, fixtures.store),
  proCheckout: () => post<CheckoutView>("/api/developers/pro/checkout", {}, fixtures.checkout),
  checkout: (b: { projectId: string; tier: "backer" | "beta" | "premium"; amountCents?: number }) => post<CheckoutView>("/api/checkout", b, fixtures.checkout),
  openBackerTier: (projectId: string) => post<unknown>(`/api/projects/${id(projectId)}/tiers`, {}, () => ({ kind: "backer", priceCents: 300 })),

  // Intelligence (A4).
  pulse: (ideaId: string) => get<ResearchView>(`/api/ideas/${id(ideaId)}/pulse`, fixtures.pulse),
  refreshPulse: (ideaId: string) => post<ResearchView>(`/api/ideas/${id(ideaId)}/pulse`, {}, fixtures.pulse),
  radar: (communityId: string) => post<ResearchView>("/api/radar", { communityId }, fixtures.radar),
  searchDevelopers: (query: string) => post<ResearchView>("/api/developers/search", { query }, fixtures.developers),
  createRelease: (b: z.infer<typeof Body.release>) => post<ReleaseView>("/api/releases", b, fixtures.release),
  release: (releaseId: string) => get<ReleaseView>(`/api/releases/${id(releaseId)}`, fixtures.release),
  testRelease: (releaseId: string) => post<ReleaseView>(`/api/releases/${id(releaseId)}/test`, {}, fixtures.release),
  play: (releaseId: string) => post<PlayView>(`/api/play/${id(releaseId)}`, {}, fixtures.play),
};
