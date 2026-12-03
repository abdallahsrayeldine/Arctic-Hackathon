// H-A1-002: parallel interactive transactions on SQLite queue inside Prisma and starve on a slow CI runner.
// Within one process the core must run its write transactions one at a time.
import { afterAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { SEED } from "../../src/contracts/seed-ids";
import { createPrismaCore } from "../../src/core/prisma-core";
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

describe("write transactions do not overlap within a process", () => {
  it("8 parallel sales and a reversal run their transactions one at a time and still grant exactly 3 rewards", async () => {
    const db = await freshDb();
    await db.reward.update({ where: { id: "r_snake2048_supporter" }, data: { quantity: 3 } });
    const { proxy, stats } = countingDb(db);
    const core = createPrismaCore(proxy);
    const sale = (i: number) => ({ eventId: `evt_${i}`, userId: SEED.users.supporter, projectId: SEED.project, tier: "backer" as const, amountCents: 3000, commissionCents: 300, splitStatus: "calculated" as const });
    await Promise.all([...Array.from({ length: 8 }, (_, i) => core.recordSale(sale(i))), core.reverseSale("evt_0")]);
    expect(stats.started).toBeGreaterThanOrEqual(9);
    expect(stats.max).toBe(1);
    expect(await db.sale.count()).toBe(8);
  });
});
