// OPTIONAL fallback for the demo when real checkout is unavailable (partner outage, key missing). NOT part of the default seed.
// It writes state that a real payment would normally create, WITHOUT any payment: no Sale row is written, so no income is shown.
// Anyone showing this must say "seeded, no real payment". Run with: npm run db:seed:fallback
import { DEMO_REPO_URL } from "./seed-data";
import { SEED } from "../contracts/seed-ids";
import type { Db } from "./db";

export const FALLBACK = {
  betaRelease: "rel_seed_beta",
  stableRelease: "rel_seed_stable",
  label: "Seeded fallback: no real payment was made",
} as const;

export async function seedFallback(db: Db): Promise<void> {
  const build = { projectId: SEED.project, repoUrl: DEMO_REPO_URL, subdir: "games/snake2048", checkStatus: "passed", published: true } as const;
  const monthFromNow = new Date(Date.now() + 30 * 86_400_000);
  await db.$transaction(async (tx) => {
    await tx.release.upsert({ where: { id: FALLBACK.betaRelease }, create: { id: FALLBACK.betaRelease, version: "0.1.0-beta", stage: "beta", ...build }, update: { ...build } });
    await tx.release.upsert({ where: { id: FALLBACK.stableRelease }, create: { id: FALLBACK.stableRelease, version: "0.1.0", stage: "stable", ...build }, update: { ...build } });
    await tx.project.update({ where: { id: SEED.project }, data: { demoReleaseId: FALLBACK.stableRelease } });
    const ent = { status: "active", periodEnd: monthFromNow };
    await tx.entitlement.upsert({
      where: { userId_projectId_tier: { userId: SEED.users.supporter, projectId: SEED.project, tier: "premium" } },
      create: { userId: SEED.users.supporter, projectId: SEED.project, tier: "premium", ...ent },
      update: ent,
    });
  });
}
