// Implemented by Agent 3, called by Agent 4 (release publishing and health checks).
export interface CommerceService {
  /** Creates the pay-what-you-want Backer tier. Safe to call twice. */
  openBackerTier(projectId: string): Promise<void>;
  /** Creates Beta Pass, and Premium if the developer is Pro. Safe to call twice. */
  openSubscriptionTiers(projectId: string): Promise<void>;
  /** false if the commission split is missing, so the developer must be paused. */
  isSplitHealthy(developerId: string): Promise<boolean>;
}
