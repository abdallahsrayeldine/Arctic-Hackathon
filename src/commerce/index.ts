// Owner: Agent 3. Replace this no-op with the real CommerceService.
import type { CommerceService } from "../contracts/commerce";
const noop: CommerceService = { async openBackerTier() {}, async openSubscriptionTiers() {}, async isSplitHealthy() { return true; } };
export const getCommerce = (): CommerceService => noop;
