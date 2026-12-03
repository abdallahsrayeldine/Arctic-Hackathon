import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { SEED } from "../../src/contracts/seed-ids";
import { GET as jamsGET, POST as jamsPOST } from "../../src/app/api/jams/route";
import { GET as entriesGET, POST as entriesPOST } from "../../src/app/api/jams/[id]/entries/route";
import { POST as votePOST } from "../../src/app/api/jams/[id]/vote/route";
import { SEED_EXTRA } from "../../src/core/seed-data";
import { createJam, enterJam, jamStatus, listEntries, listJams, voteEntry } from "../../src/core/services/jams";
import { closeDb, freshDb } from "./helpers";

const DAY = 86_400_000;
const U = SEED.users;
const C = SEED.communities;
const OPEN = SEED_EXTRA.jam; // seeded: open now in c_modding

let db: PrismaClient;
beforeEach(async () => {
  db = await freshDb();
  (globalThis as unknown as { __prisma?: PrismaClient }).__prisma = db;
});
afterAll(async () => {
  delete (globalThis as unknown as { __prisma?: PrismaClient }).__prisma;
  await closeDb();
});

const jamAt = (id: string, startOffset: number, endOffset: number, communityId: string = C.modding) =>
  db.jam.create({ data: { id, communityId, theme: `Theme ${id}`, startsAt: new Date(Date.now() + startOffset), endsAt: new Date(Date.now() + endOffset) } });
const PAST = jamAt.bind(null, "j_past", -10 * DAY, -2 * DAY);
const FUTURE = jamAt.bind(null, "j_future", 2 * DAY, 10 * DAY);

async function otherDeveloper(communityId: string = C.modding) {
  await db.user.create({ data: { id: "u_dev2", name: "Other", role: "developer" } });
  const d = await db.developer.create({ data: { id: "d_dev2", userId: "u_dev2" } });
  const p = await db.project.create({ data: { id: "p_other", developerId: d.id, communityId, name: "Other game" } });
  return { d, p };
}

const req = (url: string, uid?: string, body?: unknown) =>
  new Request(`http://x${url}`, { method: body === undefined ? "GET" : "POST", headers: { ...(uid ? { "x-user-id": uid } : {}), "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

describe("status and listing", () => {
  it("computes upcoming, open and ended", async () => {
    const now = new Date();
    expect(jamStatus({ startsAt: new Date(+now + 1000), endsAt: new Date(+now + 2000) }, now)).toBe("upcoming");
    expect(jamStatus({ startsAt: new Date(+now - 1000), endsAt: new Date(+now + 2000) }, now)).toBe("open");
    expect(jamStatus({ startsAt: new Date(+now - 2000), endsAt: now }, now)).toBe("ended");
  });

  it("lists jams with status and entryCount, filtered by community", async () => {
    await PAST(); await FUTURE();
    await db.jamEntry.create({ data: { jamId: OPEN, projectId: SEED.project } });
    const all = await listJams(db);
    expect(Object.fromEntries(all.map((j) => [j.id, j.status]))).toEqual({ [OPEN]: "open", j_past: "ended", j_future: "upcoming" });
    expect(all.find((j) => j.id === OPEN)).toMatchObject({ communityId: C.modding, entryCount: 1 });
    expect(all.find((j) => j.id === "j_past")!.entryCount).toBe(0);
    expect(await listJams(db, C.porting)).toEqual([]);
    expect((await listJams(db, C.modding)).length).toBe(3);
  });
});

describe("creating jams", () => {
  const input = () => ({ communityId: C.modding, theme: "Retro mashup", startsAt: new Date(Date.now() + DAY), endsAt: new Date(Date.now() + 5 * DAY) });

  it("only the community creator can create one", async () => {
    await expect(createJam(db, U.developer, input())).rejects.toMatchObject({ status: 403 });
    await expect(createJam(db, U.supporter, input())).rejects.toMatchObject({ status: 403 });
    const jam = await createJam(db, U.member, input()); // c_modding is created by u_member in the seed
    expect(jam).toMatchObject({ communityId: C.modding, theme: "Retro mashup", status: "upcoming", entryCount: 0 });
  });

  it("rejects an unknown community and endsAt before startsAt", async () => {
    await expect(createJam(db, U.member, { ...input(), communityId: "c_nope" })).rejects.toMatchObject({ status: 404 });
    const i = input();
    await expect(createJam(db, U.member, { ...i, endsAt: i.startsAt })).rejects.toMatchObject({ status: 400 });
  });

  it("POST /api/jams: 401, 403, 400, then 201", async () => {
    const body = { communityId: C.modding, theme: "Retro mashup", startsAt: new Date(Date.now() + DAY).toISOString(), endsAt: new Date(Date.now() + 3 * DAY).toISOString() };
    expect((await jamsPOST(req("/api/jams", undefined, body), {})).status).toBe(401);
    expect((await jamsPOST(req("/api/jams", U.developer, body), {})).status).toBe(403);
    expect((await jamsPOST(req("/api/jams", U.member, { ...body, endsAt: body.startsAt }), {})).status).toBe(400);
    expect((await jamsPOST(req("/api/jams", U.member, { ...body, startsAt: "soon" }), {})).status).toBe(400);
    expect((await jamsPOST(req("/api/jams", U.member, { theme: "x" }), {})).status).toBe(400);
    const r = await jamsPOST(req("/api/jams", U.member, body), {});
    expect(r.status).toBe(201);
    const json = await r.json();
    expect(json).toMatchObject({ ok: true, data: { communityId: C.modding, status: "upcoming", entryCount: 0 } });
    const list = await (await jamsGET(req(`/api/jams?communityId=${C.modding}`), {})).json();
    expect(list.data.map((j: { id: string }) => j.id)).toContain(json.data.id);
  });
});

describe("entering", () => {
  it("the project's developer can enter while open; response names the project", async () => {
    expect(await enterJam(db, U.developer, OPEN, SEED.project)).toEqual({ projectId: SEED.project, projectName: "Snake 2048", votes: 0 });
  });

  it("only the developer who owns the project may enter it", async () => {
    await expect(enterJam(db, U.member, OPEN, SEED.project)).rejects.toMatchObject({ status: 403 });
    await expect(enterJam(db, U.supporter, OPEN, SEED.project)).rejects.toMatchObject({ status: 403 });
    await otherDeveloper();
    await expect(enterJam(db, "u_dev2", OPEN, SEED.project)).rejects.toMatchObject({ status: 403 });
    expect(await db.jamEntry.count()).toBe(0);
  });

  it("rejects entries outside the window", async () => {
    await PAST(); await FUTURE();
    await expect(enterJam(db, U.developer, "j_past", SEED.project)).rejects.toMatchObject({ status: 409, code: "jam_closed" });
    await expect(enterJam(db, U.developer, "j_future", SEED.project)).rejects.toMatchObject({ status: 409, code: "jam_closed" });
    // boundaries: exactly at the start is open, exactly at the end is closed
    const jam = await db.jam.findUniqueOrThrow({ where: { id: OPEN } });
    await expect(enterJam(db, U.developer, OPEN, SEED.project, jam.endsAt)).rejects.toMatchObject({ status: 409 });
    await expect(enterJam(db, U.developer, OPEN, SEED.project, new Date(+jam.startsAt - 1))).rejects.toMatchObject({ status: 409 });
    await expect(enterJam(db, U.developer, OPEN, SEED.project, jam.startsAt)).resolves.toBeTruthy();
  });

  it("a duplicate entry is rejected with 409 and stays a single row", async () => {
    await enterJam(db, U.developer, OPEN, SEED.project);
    await expect(enterJam(db, U.developer, OPEN, SEED.project)).rejects.toMatchObject({ status: 409, code: "already_entered" });
    expect(await db.jamEntry.count()).toBe(1);
    const results = await Promise.allSettled([enterJam(db, U.developer, OPEN, SEED.project), enterJam(db, U.developer, OPEN, SEED.project)]);
    expect(results.every((r) => r.status === "rejected")).toBe(true);
    expect(await db.jamEntry.count()).toBe(1);
  });

  it("the project must belong to the jam's community", async () => {
    await db.project.update({ where: { id: SEED.project }, data: { communityId: C.porting } });
    await expect(enterJam(db, U.developer, OPEN, SEED.project)).rejects.toMatchObject({ status: 400, code: "wrong_community" });
  });

  it("404 for an unknown jam or project", async () => {
    await expect(enterJam(db, U.developer, "j_nope", SEED.project)).rejects.toMatchObject({ status: 404 });
    await expect(enterJam(db, U.developer, OPEN, "p_nope")).rejects.toMatchObject({ status: 404 });
  });

  it("entries route: 401, 400, 403, 201, 409, and a sorted GET", async () => {
    const url = `/api/jams/${OPEN}/entries`;
    expect((await entriesPOST(req(url, undefined, { projectId: SEED.project }), ctx(OPEN))).status).toBe(401);
    expect((await entriesPOST(req(url, U.developer, {}), ctx(OPEN))).status).toBe(400);
    expect((await entriesPOST(req(url, U.member, { projectId: SEED.project }), ctx(OPEN))).status).toBe(403);
    const created = await entriesPOST(req(url, U.developer, { projectId: SEED.project }), ctx(OPEN));
    expect(created.status).toBe(201);
    expect((await entriesPOST(req(url, U.developer, { projectId: SEED.project }), ctx(OPEN))).status).toBe(409);
    const list = await (await entriesGET(req(url), ctx(OPEN))).json();
    expect(list).toEqual({ ok: true, data: [{ projectId: SEED.project, projectName: "Snake 2048", votes: 0 }] });
    expect((await entriesGET(req("/api/jams/j_nope/entries"), ctx("j_nope"))).status).toBe(404);
  });
});

describe("voting", () => {
  beforeEach(async () => { await enterJam(db, U.developer, OPEN, SEED.project); });

  it("one vote per member per entry; the count is returned", async () => {
    expect(await voteEntry(db, U.member, OPEN, SEED.project)).toEqual({ projectId: SEED.project, votes: 1 });
    await expect(voteEntry(db, U.member, OPEN, SEED.project)).rejects.toMatchObject({ status: 409, code: "already_voted" });
    expect(await voteEntry(db, U.supporter, OPEN, SEED.project)).toEqual({ projectId: SEED.project, votes: 2 });
    expect(await db.jamVote.count()).toBe(2);
  });

  it("concurrent double-votes from one member leave exactly one vote", async () => {
    const results = await Promise.allSettled([voteEntry(db, U.member, OPEN, SEED.project), voteEntry(db, U.member, OPEN, SEED.project)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const lost = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(lost.reason).toMatchObject({ status: 409 });
    expect(await db.jamVote.count()).toBe(1);
  });

  it("a developer cannot vote for their own project", async () => {
    await expect(voteEntry(db, U.developer, OPEN, SEED.project)).rejects.toMatchObject({ status: 403, code: "self_vote" });
    expect(await db.jamVote.count()).toBe(0);
  });

  it("another developer may vote for it", async () => {
    await otherDeveloper();
    expect((await voteEntry(db, "u_dev2", OPEN, SEED.project)).votes).toBe(1);
  });

  it("rejects votes outside the window, even with an existing entry", async () => {
    await db.jam.update({ where: { id: OPEN }, data: { endsAt: new Date(Date.now() - 1000) } });
    await expect(voteEntry(db, U.member, OPEN, SEED.project)).rejects.toMatchObject({ status: 409, code: "jam_closed" });
    await db.jam.update({ where: { id: OPEN }, data: { startsAt: new Date(Date.now() + DAY), endsAt: new Date(Date.now() + 2 * DAY) } });
    await expect(voteEntry(db, U.member, OPEN, SEED.project)).rejects.toMatchObject({ status: 409, code: "jam_closed" });
    expect(await db.jamVote.count()).toBe(0);
  });

  it("the entry must exist; unknown jam is 404", async () => {
    await expect(voteEntry(db, U.member, OPEN, "p_nope")).rejects.toMatchObject({ status: 404 });
    await expect(voteEntry(db, U.member, "j_nope", SEED.project)).rejects.toMatchObject({ status: 404 });
    await otherDeveloper();
    await expect(voteEntry(db, U.member, OPEN, "p_other")).rejects.toMatchObject({ status: 404 }); // exists, but not entered
  });

  it("vote route: 401, 400, 403 self-vote, 200, 409", async () => {
    const url = `/api/jams/${OPEN}/vote`;
    const body = { projectId: SEED.project };
    expect((await votePOST(req(url, undefined, body), ctx(OPEN))).status).toBe(401);
    expect((await votePOST(req(url, U.member, {}), ctx(OPEN))).status).toBe(400);
    expect((await votePOST(req(url, U.developer, body), ctx(OPEN))).status).toBe(403);
    const ok = await votePOST(req(url, U.member, body), ctx(OPEN));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, data: { projectId: SEED.project, votes: 1 } });
    expect((await votePOST(req(url, U.member, body), ctx(OPEN))).status).toBe(409);
  });
});

describe("entries ranking", () => {
  it("sorts by votes descending with project names", async () => {
    const { p } = await otherDeveloper();
    await enterJam(db, U.developer, OPEN, SEED.project);
    await enterJam(db, "u_dev2", OPEN, p.id);
    await voteEntry(db, U.member, OPEN, p.id);
    await voteEntry(db, U.supporter, OPEN, p.id);
    await voteEntry(db, U.member, OPEN, SEED.project);
    expect(await listEntries(db, OPEN)).toEqual([
      { projectId: p.id, projectName: "Other game", votes: 2 },
      { projectId: SEED.project, projectName: "Snake 2048", votes: 1 },
    ]);
  });
});
