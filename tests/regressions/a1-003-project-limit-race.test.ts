// H-A1-003: the Free project limit must hold when creates run in parallel. The first fix (create, then keep the oldest
// `limit` rows by createdAt) was flaky because createdAt is stamped before the insert waits for the SQLite lock.
import { afterAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { createPrismaCore } from "../../src/core/prisma-core";
import { createProject } from "../../src/core/services/projects";
import { closeDb, freshDb } from "../core/helpers";

afterAll(closeDb);

function countingDb(db: PrismaClient) {
  const stats = { active: 0, max: 0, started: 0 };
  const proxy = new Proxy(db, {
    get(target, prop) {
      if (prop === "$transaction") {
        return (...args: unknown[]) => {
          stats.started++; stats.active++; stats.max = Math.max(stats.max, stats.active);
          return (target.$transaction as (...a: unknown[]) => Promise<unknown>)(...args).finally(() => { stats.active--; });
        };
      }
      const v = Reflect.get(target, prop);
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
  return { proxy, stats };
}

describe("project creation limit under parallel requests", () => {
  it("lets exactly one of 8 parallel creates through for a Free developer, one transaction at a time", async () => {
    const base = await freshDb();
    await base.user.create({ data: { id: "u_race", name: "Race Dev", role: "developer" } });
    await base.developer.create({ data: { id: "d_race", userId: "u_race" } });
    const { proxy, stats } = countingDb(base);
    const core = createPrismaCore(proxy);
    const developer = (await core.getDeveloper("d_race"))!;
    const input = { communityId: "c_modding", ideaId: null, name: "Race", summary: "x", repoUrl: "https://github.com/x/y" };
    const results = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => createProject(proxy, core, { userId: "u_race", developer }, { ...input, name: `Race ${i}` })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results) if (r.status === "rejected") expect((r.reason as { code?: string }).code).toBe("plan_limit");
    expect(await base.project.count({ where: { developerId: "d_race" } })).toBe(1);
    expect(stats.started).toBe(8);
    expect(stats.max).toBe(1);
  });
});
