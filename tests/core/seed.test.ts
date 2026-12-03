import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { SEED } from "../../src/contracts/seed-ids";
import { resetDb, seedDemo } from "../../src/core/seed-data";
import { closeDb, freshDb } from "./helpers";

async function counts(db: PrismaClient) {
  return {
    user: await db.user.count(), community: await db.community.count(), idea: await db.idea.count(),
    vote: await db.vote.count(), comment: await db.comment.count(), developer: await db.developer.count(),
    project: await db.project.count(), reward: await db.reward.count(), rewardClaim: await db.rewardClaim.count(),
    devlog: await db.devlog.count(), follow: await db.follow.count(), jam: await db.jam.count(),
    jamEntry: await db.jamEntry.count(), jamVote: await db.jamVote.count(), tier: await db.tier.count(),
    sale: await db.sale.count(), entitlement: await db.entitlement.count(), release: await db.release.count(),
    webhookEvent: await db.webhookEvent.count(), feedItem: await db.feedItem.count(), discount: await db.discount.count(),
  };
}

describe("demo seed", () => {
  let db: PrismaClient;
  beforeEach(async () => { db = await freshDb(); });
  afterAll(closeDb);

  it("is idempotent: a second and third run leave identical data", async () => {
    const before = await counts(db);
    const snapshot = async () => JSON.stringify([
      await db.user.findMany({ orderBy: { id: "asc" } }),
      await db.community.findMany({ orderBy: { id: "asc" }, select: { id: true, name: true, kind: true, creatorId: true } }),
      await db.idea.findMany({ orderBy: { id: "asc" }, select: { id: true, communityId: true, title: true, voteTarget: true } }),
      await db.vote.findMany({ orderBy: [{ ideaId: "asc" }, { userId: "asc" }] }),
      await db.reward.findMany(),
    ]);
    const data = await snapshot();
    await seedDemo(db);
    await seedDemo(db);
    expect(await counts(db)).toEqual(before);
    expect(await snapshot()).toBe(data);
  });

  it("re-sets jam dates relative to now on every run", async () => {
    await db.jam.updateMany({ data: { startsAt: new Date(0), endsAt: new Date(1000) } });
    await seedDemo(db);
    const jam = (await db.jam.findMany())[0]!;
    const now = Date.now();
    expect(jam.startsAt.getTime()).toBeLessThan(now);
    expect(jam.endsAt.getTime()).toBeGreaterThan(now + 13 * 86_400_000);
  });

  it("creates the users, communities and ideas with the right relations", async () => {
    expect((await db.user.findUniqueOrThrow({ where: { id: SEED.users.member } })).role).toBe("member");
    expect((await db.user.findUniqueOrThrow({ where: { id: SEED.users.supporter } })).role).toBe("supporter");
    expect((await db.user.findUniqueOrThrow({ where: { id: SEED.users.developer } })).role).toBe("developer");
    const modding = await db.community.findUniqueOrThrow({ where: { id: SEED.communities.modding } });
    expect(modding.kind).toBe("modding");
    expect(await db.community.count()).toBe(3);
    const idea = await db.idea.findUniqueOrThrow({ where: { id: SEED.idea } });
    expect(idea.communityId).toBe(SEED.communities.modding);
    expect(idea.title).toBe("Snake x 2048");
    expect(idea.voteTarget).toBe(25);
    expect(await db.vote.count({ where: { ideaId: SEED.idea } })).toBe(11);
    for (const c of [SEED.communities.porting, SEED.communities.revival]) {
      const ideas = await db.idea.findMany({ where: { communityId: c } });
      expect(ideas).toHaveLength(1);
      expect(await db.vote.count({ where: { ideaId: ideas[0]!.id } })).toBeGreaterThan(0);
    }
  });

  it("creates a free developer without a store, and a project linked to idea and developer", async () => {
    const dev = await db.developer.findUniqueOrThrow({ where: { id: SEED.developer } });
    expect(dev.userId).toBe(SEED.users.developer);
    expect(dev.plan).toBe("free");
    expect(dev.storeId).toBeNull();
    expect(dev.apiKeyEnc).toBeNull();
    expect([dev.researchUsed, dev.agentTestsUsed, dev.sandboxMinutesUsed]).toEqual([0, 0, 0]);
    const p = await db.project.findUniqueOrThrow({ where: { id: SEED.project } });
    expect(p).toMatchObject({ developerId: SEED.developer, communityId: SEED.communities.modding, ideaId: SEED.idea, rightsConfirmed: true });
    expect(p.repoUrl).toMatch(/^https:\/\/github\.com\//);
    expect(p.goalAmount).toBeGreaterThan(0);
    expect(p.goalTitle).toBeTruthy();
    const rewards = await db.reward.findMany({ where: { projectId: SEED.project } });
    expect(rewards).toHaveLength(1);
    expect(rewards[0]).toMatchObject({ minAmount: 2500, quantity: 20 });
    const logs = await db.devlog.findMany({ where: { projectId: SEED.project } });
    expect(logs.map((l) => l.visibility).sort()).toEqual(["backers", "public"]);
  });

  it("leaves commerce data to the demo flows and seeds exactly one jam", async () => {
    const c = await counts(db);
    expect([c.tier, c.release, c.sale, c.entitlement, c.rewardClaim, c.jamEntry, c.jamVote]).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(c.jam).toBe(1);
    const jam = (await db.jam.findMany())[0]!;
    expect(jam.communityId).toBe(SEED.communities.modding);
    expect(jam.theme).toBeTruthy();
    expect(jam.startsAt.getTime()).toBeLessThan(Date.now());
    expect(jam.endsAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("resetDb empties every table", async () => {
    await resetDb(db);
    expect(Object.values(await counts(db)).every((n) => n === 0)).toBe(true);
  });
});

describe("re-seeding during a demo", () => {
  afterAll(closeDb);
  it("keeps the developer's store, plan and usage, and reward claims made since", async () => {
    const db = await freshDb();
    await db.developer.update({ where: { id: SEED.developer }, data: { plan: "pro", storeId: "store_x", apiKeyEnc: "enc", agentTestsUsed: 3 } });
    await db.reward.update({ where: { id: "r_snake2048_supporter" }, data: { quantity: 7 } });
    await seedDemo(db);
    const dev = await db.developer.findUniqueOrThrow({ where: { id: SEED.developer } });
    expect(dev).toMatchObject({ plan: "pro", storeId: "store_x", apiKeyEnc: "enc", agentTestsUsed: 3 });
    expect((await db.reward.findUniqueOrThrow({ where: { id: "r_snake2048_supporter" } })).quantity).toBe(7);
  });
});

describe("real Pulse in the seed", () => {
  afterAll(closeDb);
  it("loads the captured Snake x 2048 result once, labelled, and never overwrites a refresh", async () => {
    const db = await freshDb();
    const row = await db.research.findUniqueOrThrow({ where: { key: "pulse:i_snake2048" } });
    const json = JSON.parse(row.json) as { items: { group: string; sources: string[]; note?: string }[] };
    expect(json.items.length).toBeGreaterThan(0);
    expect(json.items.every((i) => i.sources.length > 0 && /real Keenable result/i.test(i.note ?? ""))).toBe(true);
    expect(JSON.parse(row.sources).length).toBeGreaterThan(0);

    await db.research.update({ where: { key: row.key }, data: { json: JSON.stringify({ items: [], generatedAt: "refreshed" }) } });
    await seedDemo(db);
    expect(JSON.parse((await db.research.findUniqueOrThrow({ where: { key: row.key } })).json).generatedAt).toBe("refreshed");
    expect(await db.research.count()).toBe(1);
  });
});
