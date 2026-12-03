// HTTP contract. Web (Agent 2) builds against this; route owners implement it.
// Success: { ok: true, data }. Failure: { ok: false, error: { code, message } } with a 4xx/5xx status.
import { z } from "zod";
import { PRICES } from "./rules";
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export const Body = {
  session: z.object({ userId: z.string() }),
  community: z.object({ name: z.string().min(3), description: z.string().default("") }),
  idea: z.object({ communityId: z.string(), title: z.string().min(3), body: z.string().min(1) }),
  comment: z.object({ body: z.string().min(1) }),
  project: z.object({ communityId: z.string(), ideaId: z.string().nullable(), name: z.string().min(2), summary: z.string(), repoUrl: z.string().url() }),
  devlog: z.object({ title: z.string().min(1), body: z.string().min(1), visibility: z.enum(["public", "backers"]) }),
  reward: z.object({ minAmount: z.number().int().positive(), description: z.string().min(1), quantity: z.number().int().positive().nullable() }),
  /** "I report that the developer has no right to share this code or these assets" (content rules). */
  report: z.object({ reason: z.string().trim().min(3).max(500) }),
  goal: z.object({ goalAmount: z.number().int().positive(), goalTitle: z.string().min(1) }),
  jamEntry: z.object({ projectId: z.string() }),
  jamVote: z.object({ projectId: z.string() }),
  developerStore: z.object({ commissionPercent: z.number().int().min(5).max(10), consent: z.literal(true) }),
  // amountCents: Backer pay-what-you-want amount in cents (min PRICES.backerMin). Ignored for beta/premium, which have fixed prices.
  checkout: z.object({ projectId: z.string(), tier: z.enum(["backer", "beta", "premium"]), amountCents: z.number().int().min(PRICES.backerMin).optional() }),
  radar: z.object({ communityId: z.string() }),
  developerSearch: z.object({ query: z.string().min(3) }),
  release: z.object({ projectId: z.string(), version: z.string().min(1), stage: z.enum(["beta", "stable"]), repoUrl: z.string().url(), subdir: z.string().default(""), rightsConfirmed: z.literal(true) }),
} as const;

export interface IdeaView { id: string; communityId: string; title: string; body: string; votes: number; voteTarget: number; voted: boolean; projectId: string | null }
export interface ProjectView {
  id: string; name: string; summary: string; communityId: string; developerId: string;
  goal: { title: string; amountCents: number; raisedCents: number } | null;
  tiers: { kind: "backer" | "beta" | "premium"; priceCents: number }[];
  rewards: { id: string; minAmountCents: number; description: string; remaining: number | null }[];
  access: { backer: boolean; stable: boolean; beta: boolean; sandbox: boolean };
  following: boolean; demoReleaseId: string | null;
  /** Published releases, newest first, so the UI can find a build to play or try without browser state. Access to play is still decided by `access`. */
  releases?: { id: string; version: string; stage: "beta" | "stable" }[];
}
export interface DashboardView {
  developer: { id: string; plan: "free" | "pro"; hasStore: boolean; commissionPercent: number | null; claimUrl: string | null; claimToken: string | null; splitStatus: "split" | "calculated" | "missing" };
  usage: { research: [used: number, limit: number]; agentTest: [number, number]; sandboxMinutes: [number, number] };
  sales: { projectId: string; tier: string; amountCents: number; commissionCents: number; splitStatus: string; createdAt: string }[];
}
export interface ResearchView { items: { group: "likes" | "dislikes" | "requests" | "ideas" | "developers"; text: string; sources: string[]; note?: string }[]; cached: boolean; generatedAt: string }
export interface ReleaseView { id: string; version: string; stage: "beta" | "stable"; checkStatus: "pending" | "running" | "passed" | "needs_fixes"; published: boolean; report: { summary: string; bugs: { title: string; steps: string; severity: string }[]; funNotes: string; findings: string[] } | null }
export interface PlayView { url: string; kind: "hosted" | "desktop" | "mock"; expiresAt: string | null }
export interface CheckoutView { checkoutUrl: string }
