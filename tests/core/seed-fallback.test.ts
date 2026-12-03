import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { SEED } from "../../src/contracts/seed-ids";
import { createPrismaCore } from "../../src/core/prisma-core";
import { FALLBACK, seedFallback } from "../../src/core/seed-fallback";
import { getProjectView } from "../../src/core/services/projects";
import { closeDb, freshDb } from "./helpers";

describe("optional demo fallback seed", () => {
  let db: PrismaClient;
  beforeEach(async () => { db = await freshDb(); });
  afterAll(closeDb);

  it("is not part of the default seed: no entitlement, release or demo build until it is run", async () => {
    const core = createPrismaCore(db);
    expect(await core.hasAccess(SEED.users.supporter, SEED.project, "sandbox")).toBe(false);
    expect(await db.release.count()).toBe(0);
    expect((await core.getProject(SEED.project))?.demoReleaseId).toBeNull();
  });

  it("gives the supporter Premium, publishes a beta and a stable build, and points the demo at the stable one", async () => {
    const core = createPrismaCore(db);
    await seedFallback(db);
    for (const need of ["backer", "stable", "beta", "sandbox"] as const) expect(await core.hasAccess(SEED.users.supporter, SEED.project, need)).toBe(true);
    expect(await core.hasAccess(SEED.users.member, SEED.project, "sandbox")).toBe(false);
    const beta = await core.getRelease(FALLBACK.betaRelease), stable = await core.getRelease(FALLBACK.stableRelease);
    expect(beta).toMatchObject({ stage: "beta", checkStatus: "passed", published: true, subdir: "games/snake2048" });
    expect(stable).toMatchObject({ stage: "stable", checkStatus: "passed", published: true });
    const view = await getProjectView(db, core, SEED.project, SEED.users.supporter);
    expect(view.demoReleaseId).toBe(FALLBACK.stableRelease);
    expect(view.access).toEqual({ backer: true, stable: true, beta: true, sandbox: true });
  });

  it("never writes a sale, so no income appears from it, and is idempotent", async () => {
    await seedFallback(db);
    await seedFallback(db);
    expect(await db.sale.count()).toBe(0);
    expect(await db.release.count()).toBe(2);
    expect(await db.entitlement.count()).toBe(1);
  });
});
