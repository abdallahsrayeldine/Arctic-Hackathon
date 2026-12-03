import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { SEED } from "../../src/contracts/seed-ids";
import * as session from "../../src/app/api/session/route";
import * as communitiesRoute from "../../src/app/api/communities/route";
import * as ideasRoute from "../../src/app/api/ideas/route";
import * as voteRoute from "../../src/app/api/ideas/[id]/vote/route";
import * as commentsRoute from "../../src/app/api/ideas/[id]/comments/route";
import {
  buildIdeaView, createComment, createCommunity, createIdea, listComments, listCommunities, listIdeas, toggleVote,
} from "../../src/core/services/community";
import { closeDb, freshDb } from "./helpers";

let db: PrismaClient;
const A = SEED.users.member;
const B = SEED.users.supporter;
const C = SEED.communities.modding;

beforeEach(async () => { db = await freshDb(); });
afterAll(closeDb);

const newIdea = (title = "Fresh idea") => createIdea(db, A, { communityId: C, title, body: "Body text" });
const call = (url: string, init: RequestInit & { uid?: string } = {}) =>
  new Request(`http://x${url}`, { ...init, headers: { ...(init.uid ? { "x-user-id": init.uid } : {}), ...(init.headers as object) } });
const idCtx = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (url: string, body: unknown, uid?: string) =>
  call(url, { method: "POST", body: JSON.stringify(body), uid, headers: { "content-type": "application/json" } });

describe("votes", () => {
  it("toggles on and off", async () => {
    const idea = await newIdea();
    expect(idea.votes).toBe(0);
    expect(idea.voted).toBe(false);
    const on = await toggleVote(db, A, idea.id);
    expect(on).toMatchObject({ votes: 1, voted: true });
    const off = await toggleVote(db, A, idea.id);
    expect(off).toMatchObject({ votes: 0, voted: false });
    expect(await db.vote.count({ where: { ideaId: idea.id } })).toBe(0);
  });

  it("counts two different users and reports voted per viewer", async () => {
    const idea = await newIdea();
    await toggleVote(db, A, idea.id);
    const afterB = await toggleVote(db, B, idea.id);
    expect(afterB.votes).toBe(2);
    expect((await buildIdeaView(db, idea.id, A)).voted).toBe(true);
    expect((await buildIdeaView(db, idea.id, "u_nobody")).voted).toBe(false);
    expect((await buildIdeaView(db, idea.id, null)).voted).toBe(false);
    expect((await buildIdeaView(db, idea.id, null)).votes).toBe(2);
  });

  it("one user cannot vote twice: a lost race (P2002) counts as already voted", async () => {
    const idea = await newIdea();
    await db.vote.create({ data: { userId: A, ideaId: idea.id } });
    await expect(db.vote.create({ data: { userId: A, ideaId: idea.id } })).rejects.toMatchObject({ code: "P2002" });
    // Simulate the race: the pre-check sees no vote, then create hits the composite key.
    const racing = new Proxy(db, {
      get(target, prop, recv) {
        if (prop !== "vote") return Reflect.get(target, prop, recv);
        return new Proxy(target.vote, { get: (v, p, r) => (p === "findUnique" ? async () => null : Reflect.get(v, p, r)) });
      },
    }) as PrismaClient;
    const view = await toggleVote(racing, A, idea.id);
    expect(view.votes).toBe(1);
    expect(await db.vote.count({ where: { ideaId: idea.id, userId: A } })).toBe(1);
  });

  it("unknown idea is a 404", async () => {
    await expect(toggleVote(db, A, "nope")).rejects.toMatchObject({ status: 404 });
    await expect(buildIdeaView(db, "nope", A)).rejects.toMatchObject({ status: 404 });
  });
});

describe("ideas", () => {
  it("lists by votes desc, then oldest first, with voted flag and projectId", async () => {
    const first = await newIdea("First idea");
    const second = await newIdea("Second idea");
    const third = await newIdea("Third idea");
    await toggleVote(db, A, third.id);
    await toggleVote(db, B, third.id);
    await toggleVote(db, A, second.id);
    await db.project.create({ data: { developerId: SEED.developer, communityId: C, ideaId: second.id, name: "Built it" } });
    const list = (await listIdeas(db, C, A)).filter((i) => [first.id, second.id, third.id].includes(i.id));
    expect(list.map((i) => i.id)).toEqual([third.id, second.id, first.id]);
    expect(list.map((i) => i.votes)).toEqual([2, 1, 0]);
    expect(list.map((i) => i.voted)).toEqual([true, true, false]);
    expect(list[1]!.projectId).toEqual(expect.any(String));
    expect(list[0]!.projectId).toBeNull();
    const anon = (await listIdeas(db, C, null)).filter((i) => i.id === third.id);
    expect(anon[0]).toMatchObject({ votes: 2, voted: false });
  });

  it("is scoped to the community and returns [] for an unknown one", async () => {
    const idea = await newIdea();
    expect(await listIdeas(db, "c_nowhere", null)).toEqual([]);
    expect((await listIdeas(db, SEED.communities.porting, null)).some((i) => i.id === idea.id)).toBe(false);
  });

  it("create rejects an unknown community with 404", async () => {
    await expect(createIdea(db, A, { communityId: "c_nowhere", title: "abc", body: "x" })).rejects.toMatchObject({ status: 404 });
  });
});

describe("communities", () => {
  it("creates a general community owned by the user and lists it", async () => {
    const made = await createCommunity(db, A, { name: "Speedrun fans", description: "Fast games" });
    expect(made).toMatchObject({ name: "Speedrun fans", kind: "general", creatorId: A, description: "Fast games" });
    const list = await listCommunities(db);
    expect(list.find((c) => c.id === made.id)).toBeTruthy();
    expect(list.length).toBeGreaterThanOrEqual(3);
  });
});

describe("comments", () => {
  it("creates and lists oldest first with the author name", async () => {
    const idea = await newIdea();
    const user = (await db.user.findUnique({ where: { id: A } }))!;
    const c1 = await createComment(db, { id: user.id, name: user.name, role: "member" }, idea.id, { body: "first" });
    await createComment(db, { id: user.id, name: user.name, role: "member" }, idea.id, { body: "second" });
    expect(c1).toMatchObject({ userId: A, userName: user.name, body: "first" });
    const list = await listComments(db, idea.id);
    expect(list.map((c) => c.body)).toEqual(["first", "second"]);
  });

  it("unknown idea is a 404 for list and create", async () => {
    await expect(listComments(db, "nope")).rejects.toMatchObject({ status: 404 });
    await expect(createComment(db, { id: A, name: "x", role: "member" }, "nope", { body: "hi" })).rejects.toMatchObject({ status: 404 });
  });
});

describe("route handlers", () => {
  it("POST /api/communities: anonymous 401, signed in 201 envelope, bad body 400", async () => {
    const body = { name: "Retro club", description: "" };
    const anon = await communitiesRoute.POST(post("/api/communities", body), {});
    expect(anon.status).toBe(401);
    expect(await anon.json()).toMatchObject({ ok: false, error: { code: "unauthenticated" } });
    const ok = await communitiesRoute.POST(post("/api/communities", body, A), {});
    expect(ok.status).toBe(201);
    expect(await ok.json()).toMatchObject({ ok: true, data: { name: "Retro club", creatorId: A, kind: "general" } });
    const bad = await communitiesRoute.POST(post("/api/communities", { name: "x" }, A), {});
    expect(bad.status).toBe(400);
  });

  it("GET /api/communities is public and returns the envelope", async () => {
    const res = await communitiesRoute.GET(call("/api/communities"), {});
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(Array.isArray(json.data)).toBe(true);
  });

  it("GET /api/ideas requires communityId and allows anonymous", async () => {
    expect((await ideasRoute.GET(call("/api/ideas"), {})).status).toBe(400);
    const res = await ideasRoute.GET(call(`/api/ideas?communityId=${C}`), {});
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
  });

  it("POST /api/ideas then vote toggle over HTTP", async () => {
    expect((await ideasRoute.POST(post("/api/ideas", { communityId: C, title: "Route idea", body: "b" }), {})).status).toBe(401);
    const created = await ideasRoute.POST(post("/api/ideas", { communityId: C, title: "Route idea", body: "b" }, A), {});
    expect(created.status).toBe(201);
    const { data } = await created.json();
    expect((await voteRoute.POST(post(`/api/ideas/${data.id}/vote`, {}), idCtx(data.id))).status).toBe(401);
    const on = await (await voteRoute.POST(post(`/api/ideas/${data.id}/vote`, {}, B), idCtx(data.id))).json();
    expect(on.data).toMatchObject({ votes: 1, voted: true });
    const off = await (await voteRoute.POST(post(`/api/ideas/${data.id}/vote`, {}, B), idCtx(data.id))).json();
    expect(off.data).toMatchObject({ votes: 0, voted: false });
    expect((await voteRoute.POST(post("/api/ideas/nope/vote", {}, B), idCtx("nope"))).status).toBe(404);
  });

  it("comments route: 404 for unknown idea, 201 create, list", async () => {
    expect((await commentsRoute.GET(call("/api/ideas/nope/comments"), idCtx("nope"))).status).toBe(404);
    const idea = await newIdea();
    const made = await commentsRoute.POST(post(`/api/ideas/${idea.id}/comments`, { body: "nice" }, A), idCtx(idea.id));
    expect(made.status).toBe(201);
    const list = await (await commentsRoute.GET(call(`/api/ideas/${idea.id}/comments`), idCtx(idea.id))).json();
    expect(list.data).toHaveLength(1);
    expect(list.data[0].body).toBe("nice");
  });
});

describe("session route", () => {
  it("POST sets the my_uid cookie and returns the user; unknown user is 404", async () => {
    const res = await session.POST(post("/api/session", { userId: B }), {});
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`my_uid=${B}`);
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).not.toContain("HttpOnly");
    expect(await res.json()).toMatchObject({ ok: true, data: { id: B } });
    expect((await session.POST(post("/api/session", { userId: "ghost" }), {})).status).toBe(404);
    expect((await session.POST(post("/api/session", {}), {})).status).toBe(400);
  });

  it("GET returns the cookie user, 401 for none or unknown, and ?list=1 lists personas", async () => {
    const me = await session.GET(call("/api/session", { headers: { cookie: `my_uid=${A}` } }), {});
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ ok: true, data: { id: A } });
    expect((await session.GET(call("/api/session"), {})).status).toBe(401);
    expect((await session.GET(call("/api/session", { headers: { cookie: "my_uid=ghost" } }), {})).status).toBe(401);
    const list = await (await session.GET(call("/api/session?list=1"), {})).json();
    expect(list.data.map((u: { id: string }) => u.id)).toEqual(expect.arrayContaining([A, B, SEED.users.developer]));
  });
});
