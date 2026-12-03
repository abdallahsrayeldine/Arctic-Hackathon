export type Role = "member" | "supporter" | "developer";
export type Plan = "free" | "pro";
export type TierKind = "backer" | "beta" | "premium";
export type Need = "backer" | "stable" | "beta" | "sandbox";
export type QuotaKind = "research" | "agentTest" | "sandboxMinutes";
export type CheckStatus = "pending" | "running" | "passed" | "needs_fixes";

export interface User { id: string; name: string; role: Role }
export interface Idea { id: string; communityId: string; title: string; body: string }
export interface Developer {
  id: string; userId: string; plan: Plan; planPeriodEnd: Date | null;
  storeId: string | null; apiKeyEnc: string | null; claimTokenEnc: string | null;
  webhookSecretEnc: string | null; storeExpiresAt: Date | null; splitId: string | null;
  commissionPercent: number | null; commissionAcceptedAt: Date | null;
  researchUsed: number; agentTestsUsed: number; sandboxMinutesUsed: number;
}
export type DeveloperStore = Pick<Developer,
  "storeId" | "apiKeyEnc" | "claimTokenEnc" | "webhookSecretEnc" | "storeExpiresAt" |
  "splitId" | "commissionPercent" | "commissionAcceptedAt">;
export interface Project {
  id: string; developerId: string; communityId: string; ideaId: string | null; name: string;
  repoUrl: string; rightsConfirmed: boolean; demoReleaseId: string | null;
}
export interface Tier { projectId: string; kind: TierKind; creemProductId: string; priceCents: number }
export interface SaleInput {
  eventId: string; userId: string; projectId: string; tier: TierKind;
  amountCents: number; commissionCents: number; splitStatus: "split" | "calculated";
}
export interface Release {
  id: string; projectId: string; version: string; stage: "beta" | "stable";
  repoUrl: string; subdir: string; checkStatus: CheckStatus; published: boolean;
}
export type NewRelease = Pick<Release, "projectId" | "version" | "stage" | "repoUrl" | "subdir">;
export interface StoredResearch { key: string; type: string; json: unknown; sources: string[] }
