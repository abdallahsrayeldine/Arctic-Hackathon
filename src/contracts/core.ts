// The ONLY way commerce, intel and sandbox modules touch data. Agent 1 implements it with Prisma.
import type { Developer, DeveloperStore, Idea, Need, NewRelease, Plan, Project, QuotaKind, Release, SaleInput, StoredResearch, Tier, TierKind, User } from "./types";

export interface CoreService {
  getUser(id: string): Promise<User | null>;
  getIdea(id: string): Promise<Idea | null>;
  getDeveloper(id: string): Promise<Developer | null>;
  /** Optional (added for Idea Radar): ideas of a community. Callers must cope when absent. */
  listIdeas?(communityId: string): Promise<Idea[]>;
  /** Optional (added for Developer Finder): platform developers matching a text query; no emails. */
  searchDevelopers?(query: string): Promise<{ id: string; name: string; bio: string; profileUrl: string | null }[]>;
  getDeveloperByUser(userId: string): Promise<Developer | null>;
  getDeveloperByStoreId(storeId: string): Promise<Developer | null>;
  saveDeveloperStore(developerId: string, store: DeveloperStore): Promise<void>;
  setDeveloperPlan(developerId: string, plan: Plan, periodEnd: Date | null): Promise<void>;

  getProject(id: string): Promise<Project | null>;
  listProjectsByDeveloper(developerId: string): Promise<Project[]>;
  getTier(projectId: string, kind: TierKind): Promise<Tier | null>;
  setTier(tier: Tier): Promise<void>;

  /** true the first time an event id is seen. */
  claimEvent(eventId: string, payload: string): Promise<boolean>;
  /** Optional (A3, additive): undo claimEvent when processing threw, so CREEM's retry can reprocess. A1: delete the WebhookEvent row. */
  releaseEvent?(eventId: string): Promise<void>;
  /** Idempotent on eventId. Also grants rewards and moves the funding goal. */
  recordSale(sale: SaleInput): Promise<{ duplicate: boolean }>;
  reverseSale(eventId: string): Promise<void>;
  grantEntitlement(userId: string, projectId: string, tier: TierKind, periodEnd: Date | null): Promise<void>;
  /** at = null revokes now; a date keeps access until then. */
  revokeEntitlement(userId: string, projectId: string, tier: TierKind, at: Date | null): Promise<void>;
  hasAccess(userId: string, projectId: string, need: Need): Promise<boolean>;

  consumeQuota(developerId: string, kind: QuotaKind, amount: number): Promise<{ ok: boolean; remaining: number }>;
  /** Give back quota that was consumed for work that did not happen (never below zero). */
  refundQuota(developerId: string, kind: QuotaKind, amount: number): Promise<void>;

  getResearch(key: string): Promise<StoredResearch | null>;
  saveResearch(r: StoredResearch): Promise<void>;
  createRelease(r: NewRelease): Promise<Release>;
  getRelease(id: string): Promise<Release | null>;
  updateRelease(id: string, patch: Partial<Pick<Release, "checkStatus" | "published">>): Promise<Release>;
  saveSandboxRun(run: { releaseId: string; boatId: string; state: string; url: string | null }): Promise<void>;
  saveTestReport(report: { releaseId: string; promptId: string | null; json: unknown }): Promise<void>;
  /** Most recently saved report for a release, or null. */
  getTestReport(releaseId: string): Promise<{ promptId: string | null; json: unknown } | null>;
  addFeedItem(item: { projectId: string; type: string; title: string; url: string | null }): Promise<void>;
}
