// Projects, goal, rewards, devlogs, follows and feed: services against a real SQLite database, routes through the HTTP layer.
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { CoreService } from "../../src/contracts/core";
import { SEED } from "../../src/contracts/seed-ids";
import { createPrismaCore } from "../../src/core/prisma-core";
import { HttpError } from "../../src/core/http";
import {
  createDevlog, createProject, createReward, getGoal, getProjectView, listDevlogs, listFeed, listProjects,
  listRewards, setGoal, toggleFollow,
} from "../../src/core/services/projects";
import { closeDb, freshDb } from "./helpers";

const P = SEED.project;
const U = SEED.users;
const DAY = 86_400_000;
const newProject = { communityId: SEED.communities.modding, ideaId: SEED.idea, name: "Second", summary: "More", repoUrl: "https://github.com/x/y" };

let db: PrismaClient;
let core: CoreService;

beforeEach(async () => {
  db = await freshDb();
  core = createPrismaCore(db);
  // A second developer who owns nothing.
  await db.user.create({ data: { id: "u_dev2", name: "Other Dev", role: "developer" } });
  await db.developer.create({ data: { id: "d_dev2", userId: "u_dev2" } });
});
afterAll(closeDb);

const titles = (l: { title: string }[]) => l.map((d) => d.title);
async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof HttpError) return e.code;
    throw e;
  }
  return "no_error";
}

describe("backers-only devlogs", () => {
  it("shows only public devlogs to anonymous, member and supporter without entitlement", async () => {
    for (const uid of [null, U.member, U.supporter]) {
      expect(titles(await listDevlogs(db, core, P, uid))).toEqual(["Kickoff"]);
    }
  });

  it("shows backers-only devlogs (newest first) to the owner and to a backer", async () => {
    expect(titles(await listDevlogs(db, core, P, U.developer))).toEqual(["Backer preview notes", "Kickoff"]);
    await core.grantEntitlement(U.supporter, P, "backer", null);
    expect(titles(await listDevlogs(db, core, P, U.supporter))).toEqual(["Backer preview notes", "Kickoff"]);
  });

  it("a higher tier (beta) also reads them", async () => {
    await core.grantEntitlement(U.supporter, P, "beta", null);
    expect(await listDevlogs(db, core, P, U.supporter)).toHaveLength(2);
  });

  it("omits them again after revoke now or expiry, and never leaks the body", async () => {
    await core.grantEntitlement(U.supporter, P, "backer", null);
    await core.revokeEntitlement(U.supporter, P, "backer", null);
    expect(titles(await listDevlogs(db, core, P, U.supporter))).toEqual(["Kickoff"]);

    await core.grantEntitlement(U.member, P, "backer", new Date(Date.now() - DAY));
    const seen = await listDevlogs(db, core, P, U.member);
    expect(titles(seen)).toEqual(["Kickoff"]);
    expect(JSON.stringify(seen)).not.toContain("merge rules");
  });

  it("a backer of another project does not get access", async () => {
    await db.project.create({ data: { id: "p_other", developerId: "d_dev2", communityId: SEED.communities.modding, name: "Other" } });
    await core.grantEntitlement(U.supporter, "p_other", "backer", null);
    expect(titles(await listDevlogs(db, core, P, U.supporter))).toEqual(["Kickoff"]);
  });

  it("404 for an unknown project", async () => {
    expect(await code(listDevlogs(db, core, "nope", null))).toBe("not_found");
  });
});

describe("owner-only writes", () => {
  it("non-owner developer, member and unknown project are refused", async () => {
    const dl = { title: "T", body: "B", visibility: "public" as const };
    expect(await code(createDevlog(db, core, "u_dev2", P, dl))).toBe("forbidden");
    expect(await code(createDevlog(db, core, U.member, P, dl))).toBe("forbidden");
    expect(await code(createReward(db, core, "u_dev2", P, { minAmount: 100, description: "x", quantity: null }))).toBe("forbidden");
    expect(await code(setGoal(db, core, "u_dev2", P, { goalAmount: 100, goalTitle: "x" }))).toBe("forbidden");
    expect(await code(setGoal(db, core, U.developer, "nope", { goalAmount: 100, goalTitle: "x" }))).toBe("not_found");
    expect(await db.devlog.count({ where: { projectId: P } })).toBe(2);
    expect(await db.reward.count({ where: { projectId: P } })).toBe(1);
    expect((await getGoal(db, P))?.amountCents).toBe(50_000);
  });

  it("the owner writes devlog, reward and goal", async () => {
    const dl = await createDevlog(db, core, U.developer, P, { title: "Public one", body: "B", visibility: "public" });
    expect(dl.visibility).toBe("public");
    expect(titles(await listDevlogs(db, core, P, null))[0]).toBe("Public one");

    const rw = await createReward(db, core, U.developer, P, { minAmount: 5000, description: "Beta key", quantity: null });
    expect(rw).toMatchObject({ minAmountCents: 5000, description: "Beta key", remaining: null });
    expect((await listRewards(db, P)).map((r) => r.minAmountCents)).toEqual([2500, 5000]);

    const goal = await setGoal(db, core, U.developer, P, { goalAmount: 90_000, goalTitle: "New goal" });
    expect(goal).toEqual({ title: "New goal", amountCents: 90_000, raisedCents: 0 });
  });
});

describe("project creation and plan limit", () => {
  const dev = async (id: string) => ({ userId: id === "d_dev" ? U.developer : "u_dev2", developer: (await core.getDeveloper(id))! });

  it("Free allows one project: the seeded developer already has one", async () => {
    expect(await code(createProject(db, core, await dev("d_dev"), newProject))).toBe("plan_limit");
    expect(await db.project.count({ where: { developerId: "d_dev" } })).toBe(1);
  });

  it("a Free developer with no project can create one, with rightsConfirmed false", async () => {
    const view = await createProject(db, core, await dev("d_dev2"), newProject);
    expect(view).toMatchObject({ name: "Second", developerId: "d_dev2", goal: null, tiers: [], rewards: [], following: false, demoReleaseId: null });
    expect(view.access).toEqual({ backer: false, stable: false, beta: false, sandbox: false }); // owners get no shortcut
    expect((await db.project.findUnique({ where: { id: view.id } }))?.rightsConfirmed).toBe(false);
    expect(await code(createProject(db, core, await dev("d_dev2"), { ...newProject, name: "Third" }))).toBe("plan_limit");
  });

  it("Pro allows more; a lapsed Pro is back to the Free limit", async () => {
    await core.setDeveloperPlan("d_dev", "pro", new Date(Date.now() + 30 * DAY));
    await createProject(db, core, await dev("d_dev"), newProject);
    await createProject(db, core, await dev("d_dev"), { ...newProject, name: "Third" });
    expect(await db.project.count({ where: { developerId: "d_dev" } })).toBe(3);

    await core.setDeveloperPlan("d_dev", "pro", new Date(Date.now() - DAY));
    expect(await code(createProject(db, core, await dev("d_dev"), { ...newProject, name: "Fourth" }))).toBe("plan_limit");
  });

  it("unknown community or idea is refused", async () => {
    await core.setDeveloperPlan("d_dev", "pro", null);
    expect(await code(createProject(db, core, await dev("d_dev"), { ...newProject, communityId: "nope" }))).toBe("not_found");
    expect(await code(createProject(db, core, await dev("d_dev"), { ...newProject, ideaId: "nope" }))).toBe("not_found");
    expect(await createProject(db, core, await dev("d_dev"), { ...newProject, ideaId: null })).toMatchObject({ name: "Second" });
  });

  it("parallel creates cannot beat the Free limit", async () => {
    const d2 = await dev("d_dev2");
    const results = await Promise.allSettled([1, 2, 3, 4].map((i) => createProject(db, core, d2, { ...newProject, name: `Race ${i}` })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results) if (r.status === "rejected") expect((r.reason as HttpError).code).toBe("plan_limit");
    expect(await db.project.count({ where: { developerId: "d_dev2" } })).toBe(1);
  });

  it("an idea must belong to the chosen community", async () => {
    await core.setDeveloperPlan("d_dev", "pro", null);
    expect(await code(createProject(db, core, await dev("d_dev"), { ...newProject, communityId: SEED.communities.porting }))).toBe("wrong_community");
  });

  it("lists by community and by developer", async () => {
    expect((await listProjects(db, core, { communityId: SEED.communities.modding, userId: null })).map((p) => p.id)).toEqual([P]);
    expect(await listProjects(db, core, { communityId: SEED.communities.porting, userId: null })).toEqual([]);
    expect(await listProjects(db, core, { developerId: "d_dev2", userId: null })).toEqual([]);
    expect(await listProjects(db, core, { developerId: "d_dev", userId: null })).toHaveLength(1);
  });
});

describe("ProjectView", () => {
  it("anonymous has no access and sees goal and rewards", async () => {
    const v = await getProjectView(db, core, P, null);
    expect(v.access).toEqual({ backer: false, stable: false, beta: false, sandbox: false });
    expect(v.following).toBe(false);
    expect(v.goal).toEqual({ title: "Polish the game and add touch controls", amountCents: 50_000, raisedCents: 0 });
    expect(v.rewards).toEqual([{ id: "r_snake2048_supporter", minAmountCents: 2500, description: "Your name in the game credits", remaining: 20 }]);
    expect(JSON.stringify(v)).not.toMatch(/commission|creem/i);
  });

  it("access flags follow the entitlement tier; the owner has no shortcut", async () => {
    await core.grantEntitlement(U.supporter, P, "backer", null);
    expect((await getProjectView(db, core, P, U.supporter)).access).toEqual({ backer: true, stable: true, beta: false, sandbox: false });
    await core.grantEntitlement(U.supporter, P, "beta", null);
    expect((await getProjectView(db, core, P, U.supporter)).access).toEqual({ backer: true, stable: true, beta: true, sandbox: false });
    await core.grantEntitlement(U.supporter, P, "premium", null);
    expect((await getProjectView(db, core, P, U.supporter)).access.sandbox).toBe(true);
    expect((await getProjectView(db, core, P, U.member)).access.backer).toBe(false);
    // Same answer as the play and release routes give: ownership alone grants nothing in hasAccess.
    expect((await getProjectView(db, core, P, U.developer)).access).toEqual({ backer: false, stable: false, beta: false, sandbox: false });
    expect((await getProjectView(db, core, P, "u_dev2")).access.backer).toBe(false);
  });

  it("lists tiers from the Tier table and 404s on a missing project", async () => {
    await core.setTier({ projectId: P, kind: "backer", creemProductId: "prod_secret", priceCents: 1000 });
    const v = await getProjectView(db, core, P, null);
    expect(v.tiers).toEqual([{ kind: "backer", priceCents: 1000 }]);
    expect(JSON.stringify(v)).not.toContain("prod_secret");
    expect(await code(getProjectView(db, core, "nope", null))).toBe("not_found");
  });

  it("goal bar and reward remaining move with a sale and move back on reverse", async () => {
    const sale = { eventId: "evt_1", userId: U.supporter, projectId: P, tier: "backer" as const, amountCents: 3000, commissionCents: 300, splitStatus: "split" as const };
    await core.recordSale(sale);
    let v = await getProjectView(db, core, P, null);
    expect(v.goal?.raisedCents).toBe(3000);
    expect(v.rewards[0]?.remaining).toBe(19);

    await core.recordSale({ ...sale, eventId: "evt_2", amountCents: 1000 }); // below reward minimum
    v = await getProjectView(db, core, P, null);
    expect(v.goal?.raisedCents).toBe(4000);
    expect(v.rewards[0]?.remaining).toBe(19);

    await core.reverseSale("evt_1");
    v = await getProjectView(db, core, P, null);
    expect(v.goal?.raisedCents).toBe(1000);
    expect(v.rewards[0]?.remaining).toBe(20);
  });

  it("goal is null when the project has none", async () => {
    await db.project.update({ where: { id: P }, data: { goalAmount: null, goalTitle: null } });
    expect((await getProjectView(db, core, P, null)).goal).toBeNull();
  });
});

describe("follow and feed", () => {
  it("toggles follow and reflects it in ProjectView", async () => {
    expect(await toggleFollow(db, U.member, P)).toEqual({ following: true });
    expect((await getProjectView(db, core, P, U.member)).following).toBe(true);
    expect((await getProjectView(db, core, P, U.supporter)).following).toBe(false);
    expect(await toggleFollow(db, U.member, P)).toEqual({ following: false });
    expect((await getProjectView(db, core, P, U.member)).following).toBe(false);
    expect(await code(toggleFollow(db, U.member, "nope"))).toBe("not_found");
  });

  it("posting a devlog writes a feed item for followers; backers-only ones need backer access", async () => {
    await toggleFollow(db, U.member, P);
    await toggleFollow(db, U.supporter, P);
    await createDevlog(db, core, U.developer, P, { title: "Open news", body: "B", visibility: "public" });
    await createDevlog(db, core, U.developer, P, { title: "Backer news", body: "B", visibility: "backers" });

    expect((await listFeed(db, core, U.member)).map((i) => i.title)).toEqual(["Open news"]);
    expect((await listFeed(db, core, U.supporter)).map((i) => i.title)).toEqual(["Open news"]);

    await core.grantEntitlement(U.supporter, P, "backer", null);
    const feed = await listFeed(db, core, U.supporter);
    expect(feed.map((i) => i.title)).toEqual(["Backer news", "Open news"]);
    expect(feed[0]).toMatchObject({ projectId: P, projectName: "Snake 2048", type: "devlog_backers", url: null });

    await core.revokeEntitlement(U.supporter, P, "backer", null);
    expect((await listFeed(db, core, U.supporter)).map((i) => i.title)).toEqual(["Open news"]);
  });

  it("the owner following their own project sees backers-only items; non-followers see nothing", async () => {
    await toggleFollow(db, U.developer, P);
    await createDevlog(db, core, U.developer, P, { title: "Backer news", body: "B", visibility: "backers" });
    expect((await listFeed(db, core, U.developer)).map((i) => i.title)).toEqual(["Backer news"]);
    expect(await listFeed(db, core, U.member)).toEqual([]);
  });

  it("only followed projects appear, newest first, capped at 50", async () => {
    await db.project.create({ data: { id: "p_other", developerId: "d_dev2", communityId: SEED.communities.modding, name: "Other" } });
    await core.addFeedItem({ projectId: "p_other", type: "release", title: "Not followed", url: null });
    await toggleFollow(db, U.member, P);
    const base = Date.now();
    await db.feedItem.createMany({ data: Array.from({ length: 55 }, (_, i) => ({ projectId: P, type: "release", title: `item ${i}`, createdAt: new Date(base + i * 1000) })) });
    const feed = await listFeed(db, core, U.member);
    expect(feed).toHaveLength(50);
    expect(feed[0]?.title).toBe("item 54");
    expect(feed.some((i) => i.title === "Not followed")).toBe(false);
  });
});

describe("HTTP routes", () => {
  const g = globalThis as unknown as { __core?: CoreService; __prisma?: PrismaClient };
  const as = (uid: string | null, init: RequestInit = {}): RequestInit => ({ ...init, headers: { ...(uid ? { "x-user-id": uid } : {}), "content-type": "application/json" } });
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

  beforeEach(() => {
    g.__prisma = db;
    g.__core = core;
  });

  it("devlogs GET hides backers-only from anonymous; POST by a non-owner is a 403 envelope", async () => {
    const devlogs = await import("../../src/app/api/projects/[id]/devlogs/route");
    const anon = await (await devlogs.GET(new Request("http://t/api/projects/x/devlogs"), ctx(P))).json();
    expect(anon.ok).toBe(true);
    expect(anon.data.map((d: { title: string }) => d.title)).toEqual(["Kickoff"]);

    const denied = await devlogs.POST(new Request("http://t/x", as(U.member, { method: "POST", body: JSON.stringify({ title: "a", body: "b", visibility: "public" }) })), ctx(P));
    expect(denied.status).toBe(403);
    expect((await denied.json()).error.code).toBe("forbidden");

    const noAuth = await devlogs.POST(new Request("http://t/x", as(null, { method: "POST", body: "{}" })), ctx(P));
    expect(noAuth.status).toBe(401);

    const created = await devlogs.POST(new Request("http://t/x", as(U.developer, { method: "POST", body: JSON.stringify({ title: "a", body: "b", visibility: "public" }) })), ctx(P));
    expect(created.status).toBe(201);
  });

  it("POST /api/projects returns plan_limit 403 for a Free developer with a project, 201 for one without", async () => {
    const projects = await import("../../src/app/api/projects/route");
    const post = (uid: string) => projects.POST(new Request("http://t/api/projects", as(uid, { method: "POST", body: JSON.stringify(newProject) })), undefined);
    const limited = await post(U.developer);
    expect(limited.status).toBe(403);
    expect((await limited.json()).error.code).toBe("plan_limit");
    expect((await post(U.member)).status).toBe(403); // not a developer
    const created = await post("u_dev2");
    expect(created.status).toBe(201);
    expect((await created.json()).data.name).toBe("Second");
    expect((await projects.POST(new Request("http://t/x", as("u_dev2", { method: "POST", body: "{}" })), undefined)).status).toBe(400);
  });

  it("GET /api/projects?mine=1, /api/projects/[id], follow and feed", async () => {
    const projects = await import("../../src/app/api/projects/route");
    const mine = await (await projects.GET(new Request("http://t/api/projects?mine=1", as(U.developer)), undefined)).json();
    expect(mine.data.map((p: { id: string }) => p.id)).toEqual([P]);
    expect((await projects.GET(new Request("http://t/api/projects?mine=1", as(U.member)), undefined)).status).toBe(403);

    const one = await import("../../src/app/api/projects/[id]/route");
    expect((await one.GET(new Request("http://t/x"), ctx("nope"))).status).toBe(404);
    expect((await (await one.GET(new Request("http://t/x", as(U.developer)), ctx(P))).json()).data.access.sandbox).toBe(false); // owners get no access shortcut

    const follow = await import("../../src/app/api/projects/[id]/follow/route");
    expect((await follow.POST(new Request("http://t/x", as(null, { method: "POST" })), ctx(P))).status).toBe(401);
    expect((await (await follow.POST(new Request("http://t/x", as(U.member, { method: "POST" })), ctx(P))).json()).data).toEqual({ following: true });

    const feed = await import("../../src/app/api/feed/route");
    expect((await feed.GET(new Request("http://t/x", as(null)), undefined)).status).toBe(401);
    expect((await (await feed.GET(new Request("http://t/x", as(U.member)), undefined)).json()).ok).toBe(true);
  });

  it("rewards and goal routes: public reads, owner-only writes", async () => {
    const rewards = await import("../../src/app/api/projects/[id]/rewards/route");
    const goal = await import("../../src/app/api/projects/[id]/goal/route");
    expect((await (await rewards.GET(new Request("http://t/x"), ctx(P))).json()).data).toHaveLength(1);
    expect((await (await goal.GET(new Request("http://t/x"), ctx(P))).json()).data.amountCents).toBe(50_000);
    const rw = JSON.stringify({ minAmount: 100, description: "d", quantity: null });
    expect((await rewards.POST(new Request("http://t/x", as("u_dev2", { method: "POST", body: rw })), ctx(P))).status).toBe(403);
    expect((await rewards.POST(new Request("http://t/x", as(U.developer, { method: "POST", body: rw })), ctx(P))).status).toBe(201);
    const gl = JSON.stringify({ goalAmount: 70_000, goalTitle: "G" });
    expect((await goal.POST(new Request("http://t/x", as("u_dev2", { method: "POST", body: gl })), ctx(P))).status).toBe(403);
    expect((await (await goal.POST(new Request("http://t/x", as(U.developer, { method: "POST", body: gl })), ctx(P))).json()).data).toEqual({ title: "G", amountCents: 70_000, raisedCents: 0 });
  });
});

describe("ProjectView.releases", () => {
  it("lists only published releases, newest first, for anyone", async () => {
    const hidden = await db.release.create({ data: { projectId: P, version: "0.0.1", stage: "beta", repoUrl: "https://github.com/x/y", subdir: "", checkStatus: "needs_fixes", published: false } });
    const older = await db.release.create({ data: { projectId: P, version: "0.1.0", stage: "beta", repoUrl: "https://github.com/x/y", subdir: "", checkStatus: "passed", published: true, createdAt: new Date(Date.now() - 60_000) } });
    const newer = await db.release.create({ data: { projectId: P, version: "0.2.0", stage: "stable", repoUrl: "https://github.com/x/y", subdir: "", checkStatus: "passed", published: true } });
    const anon = await getProjectView(db, core, P, null);
    expect(anon.releases).toEqual([{ id: newer.id, version: "0.2.0", stage: "stable" }, { id: older.id, version: "0.1.0", stage: "beta" }]);
    expect(JSON.stringify(anon)).not.toContain(hidden.id);
    expect(anon.access.sandbox).toBe(false); // listing a build grants no access
  });
});
