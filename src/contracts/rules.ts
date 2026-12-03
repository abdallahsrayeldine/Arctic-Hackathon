// Product rules shared by every module. Pure functions only.
import type { Need, Plan, TierKind } from "./types";

export const PRICES = { proMonthly: 2900, backerMin: 300, backerSuggested: 1000, beta: 800, premium: 1500 } as const;
export const COMMISSION = { min: 5, max: 10, default: 10 } as const;
export const LIMITS: Record<Plan, { projects: number; research: number; agentTest: number; sandboxMinutes: number; monitoring: boolean; sellPremium: boolean }> = {
  free: { projects: 1, research: 5, agentTest: 1, sandboxMinutes: 30, monitoring: false, sellPremium: false },
  pro: { projects: 1000, research: 100, agentTest: 20, sandboxMinutes: 600, monitoring: true, sellPremium: true },
};
export const isValidCommission = (p: number) => Number.isInteger(p) && p >= COMMISSION.min && p <= COMMISSION.max;

const GRANTS: Record<Need, TierKind[]> = {
  backer: ["backer", "beta", "premium"],
  stable: ["backer", "beta", "premium"],
  beta: ["beta", "premium"],
  sandbox: ["premium"],
};
export const tierGrants = (tier: TierKind, need: Need) => GRANTS[need].includes(tier);
