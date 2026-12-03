// Developer dashboard (/api/me). Reads ONE developer by id; the route passes only the signed-in developer's id.
import { LIMITS } from "../../contracts/rules";
import type { Plan } from "../../contracts/types";
import type { DashboardView } from "../../contracts/api";
import { decrypt } from "../crypto";
import type { Db } from "../db";

/** CREEM's keyless sandbox always claims at this address (docs/agents/AGENT-3-commerce.md); it is not stored per developer. */
export const CLAIM_URL = "https://creem.io/claim";

/** Pro counts only while planPeriodEnd is empty or in the future. A lapsed Pro gets Free limits. */
export function effectivePlan(dev: { plan: string; planPeriodEnd: Date | null }, now: Date = new Date()): Plan {
  if (dev.plan !== "pro") return "free";
  return dev.planPeriodEnd === null || dev.planPeriodEnd.getTime() > now.getTime() ? "pro" : "free";
}

const monthStartUtc = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

/** Returns null when the developer does not exist. Never returns any *Enc value except the decrypted claim token. */
export async function getDashboard(db: Db, developerId: string, now: Date = new Date()): Promise<DashboardView | null> {
  const dev = await db.developer.findUnique({ where: { id: developerId } });
  if (!dev) return null;

  const plan = effectivePlan(dev, now);
  const limits = LIMITS[plan];
  const stale = dev.quotaPeriodStart < monthStartUtc(now); // counters reset when the stored period is before this month
  const used = (n: number) => (stale ? 0 : n);

  let claimToken: string | null = null;
  if (dev.claimTokenEnc) {
    try {
      claimToken = decrypt(dev.claimTokenEnc);
    } catch {
      claimToken = null; // wrong key or tampered value: show nothing rather than fail the dashboard
    }
  }

  const projects = await db.project.findMany({ where: { developerId: dev.id }, select: { id: true } });
  const sales = await db.sale.findMany({
    where: { projectId: { in: projects.map((p) => p.id) } },
    orderBy: [{ createdAt: "desc" }, { eventId: "desc" }],
  });

  return {
    developer: {
      id: dev.id,
      plan,
      hasStore: dev.storeId !== null,
      commissionPercent: dev.commissionPercent,
      claimUrl: dev.storeId !== null && dev.claimTokenEnc ? CLAIM_URL : null,
      claimToken,
      splitStatus: dev.storeId === null ? "missing" : dev.splitId ? "split" : "calculated",
    },
    usage: {
      research: [used(dev.researchUsed), limits.research],
      agentTest: [used(dev.agentTestsUsed), limits.agentTest],
      sandboxMinutes: [used(dev.sandboxMinutesUsed), limits.sandboxMinutes],
    },
    sales: sales.map((s) => ({
      projectId: s.projectId,
      tier: s.tier,
      amountCents: s.amountCents,
      commissionCents: s.commissionCents,
      splitStatus: s.splitStatus,
      createdAt: s.createdAt.toISOString(),
    })),
  };
}
