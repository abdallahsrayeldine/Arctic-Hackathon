// Typed client for the Mergeyard HTTP API. UI code only talks to this file.
import type { z } from "zod";
import type { ApiResult, Body, CheckoutView, DashboardView, IdeaView, PlayView, ProjectView, ReleaseView, ResearchView } from "../contracts/api";
import type { User } from "../contracts/types";

export type WebResult<T> = ApiResult<T>;
export interface ApiDeps { fetch?: typeof fetch }

// Shapes mirror the real A1 services (src/core/services/*). Fields marked optional are either
// absent on some routes or only present in the real API.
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
  opts: { method?: "GET" | "POST"; body?: unknown } = {},
  deps: ApiDeps = {},
): Promise<WebResult<T>> {
  const d = { ...overrideDeps, ...deps };
  const doFetch = d.fetch ?? globalThis.fetch;
  const method = opts.method ?? "GET";
  const bad = (status: number): WebResult<T> => ({ ok: false, error: { code: "bad_response", message: `Unexpected response (${status}) from ${path}` } });
  let res: Response;
  try {
    res = await doFetch(path, {
      method,
      credentials: "same-origin",
      headers: opts.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e) {
    return { ok: false, error: { code: "network", message: e instanceof Error ? e.message : "Network error" } };
  }
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return bad(res.status);
  }
  if (!isEnvelope(json)) return bad(res.status);
  return json as WebResult<T>;
}

const get = <T>(path: string) => request<T>(path);
const post = <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body: body ?? {} });
const q = (params: Record<string, string | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) s.set(k, v);
  const out = s.toString();
  return out ? `?${out}` : "";
};
const id = encodeURIComponent;

export const api = {
  listPersonas: () => get<User[]>("/api/session?list=1"),
  currentUser: () => get<User>("/api/session"),
  setPersona: (userId: string) => post<User>("/api/session", { userId }),

  communities: () => get<CommunityItem[]>("/api/communities"),
  createCommunity: (b: { name: string; description: string }) => post<CommunityItem>("/api/communities", b),

  ideas: (communityId: string) => get<IdeaView[]>(`/api/ideas${q({ communityId })}`),
  createIdea: (b: z.infer<typeof Body.idea>) => post<IdeaView>("/api/ideas", b),
  vote: (ideaId: string) => post<IdeaView>(`/api/ideas/${id(ideaId)}/vote`, {}),
  comments: (ideaId: string) => get<CommentItem[]>(`/api/ideas/${id(ideaId)}/comments`),
  addComment: (ideaId: string, body: string) => post<CommentItem>(`/api/ideas/${id(ideaId)}/comments`, { body }),

  projects: (opts: { communityId?: string; mine?: boolean } = {}) =>
    get<ProjectView[]>(`/api/projects${q({ communityId: opts.communityId, mine: opts.mine ? "1" : undefined })}`),
  project: (projectId: string) => get<ProjectView>(`/api/projects/${id(projectId)}`),
  createProject: (b: z.infer<typeof Body.project>) => post<ProjectView>("/api/projects", b),
  follow: (projectId: string) => post<{ following: boolean }>(`/api/projects/${id(projectId)}/follow`, {}),
  /** Releases of one project (owner sees all, others only published ones they can access). */
  projectReleases: (projectId: string) => get<ReleaseView[]>(`/api/projects/${id(projectId)}/releases`),
  /** Report a project for missing rights to share code or assets. */
  reportProject: (projectId: string, reason: string) => post<{ id: string; createdAt: string }>(`/api/projects/${id(projectId)}/report`, { reason }),
  feed: () => get<FeedItem[]>("/api/feed"),
  rewards: (projectId: string) => get<RewardItem[]>(`/api/projects/${id(projectId)}/rewards`),
  goal: (projectId: string) => get<GoalItem>(`/api/projects/${id(projectId)}/goal`),
  devlogs: (projectId: string) => get<DevlogItem[]>(`/api/projects/${id(projectId)}/devlogs`),
  createDevlog: (projectId: string, b: z.infer<typeof Body.devlog>) =>
    post<DevlogItem>(`/api/projects/${id(projectId)}/devlogs`, b),
  createReward: (projectId: string, b: z.infer<typeof Body.reward>) => post<unknown>(`/api/projects/${id(projectId)}/rewards`, b),
  setGoal: (projectId: string, b: z.infer<typeof Body.goal>) => post<unknown>(`/api/projects/${id(projectId)}/goal`, b),

  me: () => get<DashboardView>("/api/me"),

  jams: (communityId?: string) => get<JamItem[]>(`/api/jams${q({ communityId })}`),
  createJam: (b: { communityId: string; theme: string; startsAt: string; endsAt: string }) => post<JamItem>("/api/jams", b),
  /** Entries of one jam, sorted by votes (GET /api/jams/[id]/entries). */
  jamEntries: (jamId: string) => get<JamEntryItem[]>(`/api/jams/${id(jamId)}/entries`),
  enterJam: (jamId: string, projectId: string) => post<JamEntryItem>(`/api/jams/${id(jamId)}/entries`, { projectId }),
  voteJam: (jamId: string, projectId: string) => post<JamEntryItem>(`/api/jams/${id(jamId)}/vote`, { projectId }),

  // Commerce (A3). Real CREEM routes only; a missing route is an error, never a stand-in.
  createStore: (b: { commissionPercent: number; consent: true }) => post<StoreResult>("/api/developers/store", b),
  proCheckout: () => post<CheckoutView>("/api/developers/pro/checkout", {}),
  checkout: (b: { projectId: string; tier: "backer" | "beta" | "premium" }) => post<CheckoutView>("/api/checkout", b),
  openBackerTier: (projectId: string) => post<unknown>(`/api/projects/${id(projectId)}/tiers`, {}),

  // Intelligence (A4).
  pulse: (ideaId: string) => get<ResearchView>(`/api/ideas/${id(ideaId)}/pulse`),
  refreshPulse: (ideaId: string) => post<ResearchView>(`/api/ideas/${id(ideaId)}/pulse`, {}),
  radar: (communityId: string) => post<ResearchView>("/api/radar", { communityId }),
  createRelease: (b: z.infer<typeof Body.release>) => post<ReleaseView>("/api/releases", b),
  release: (releaseId: string) => get<ReleaseView>(`/api/releases/${id(releaseId)}`),
  testRelease: (releaseId: string) => post<ReleaseView>(`/api/releases/${id(releaseId)}/test`, {}),
  play: (releaseId: string) => post<PlayView>(`/api/play/${id(releaseId)}`, {}),
};
