import { afterEach, describe, expect, it } from "vitest";
import { SEED } from "../../src/contracts/seed-ids";
import { isPersona } from "../../src/components/PersonaSwitcher";
import { api, setApiDeps } from "../../src/web/api";
import { fixtures } from "../../src/web/fixtures";

afterEach(() => setApiDeps());
const notFound = (async () => new Response("<html>404</html>", { status: 404 })) as typeof fetch;

describe("fixtures match real response shapes", () => {
  it("personas are only Mia, Sam and Dev", () => {
    expect(fixtures.personas().map((p) => [p.id, p.name, p.role])).toEqual([
      [SEED.users.member, "Mia", "member"], [SEED.users.supporter, "Sam", "supporter"], [SEED.users.developer, "Dev", "developer"],
    ]);
  });
  it("communities, comments, devlogs, jams and feed carry the real fields", () => {
    for (const c of fixtures.communities()) expect(c).toMatchObject({ kind: expect.any(String), creatorId: expect.any(String), createdAt: expect.any(String) });
    expect(fixtures.comments()[0]).toMatchObject({ userId: expect.any(String), userName: expect.any(String) });
    expect(fixtures.devlogs().every((d) => d.projectId === SEED.project)).toBe(true);
    expect(fixtures.jams()[0]).toMatchObject({ status: "open", entryCount: 1 });
    expect(fixtures.jamEntries()[0]).toEqual({ projectId: SEED.project, projectName: "Snake 2048", votes: 3 });
    expect(fixtures.feed()[0]).toMatchObject({ projectId: SEED.project, projectName: "Snake 2048", type: "devlog", url: null });
  });
  it("seed ids and numbers agree with the seed data", () => {
    expect(fixtures.ideas(SEED.communities.modding)[0]).toMatchObject({ id: SEED.idea, votes: 11, voteTarget: 25, projectId: SEED.project });
    expect(fixtures.ideas(SEED.communities.porting)[0]!.id).toBe("i_porting_demo");
    expect(fixtures.ideas(SEED.communities.revival)[0]!.id).toBe("i_revival_demo");
    expect(fixtures.project()).toMatchObject({ id: SEED.project, name: "Snake 2048", developerId: SEED.developer });
    expect(fixtures.project().goal).toMatchObject({ amountCents: 50000 });
  });
  it("locked backers devlog never carries its body", () => {
    const locked = fixtures.devlogs().filter((d) => d.visibility === "backers");
    expect(locked.length).toBeGreaterThan(0);
    for (const d of locked) { expect(d.locked).toBe(true); expect(d.body).toBe("");  }
  });
});

describe("new api methods", () => {
  it("jamEntries, rewards, goal hit the real routes", async () => {
    const calls: string[] = [];
    setApiDeps({ fetch: (async (p: RequestInfo | URL) => { calls.push(String(p)); return new Response(JSON.stringify({ ok: true, data: [] })); }) as typeof fetch, fixtures: false });
    await api.jamEntries("j 1");
    await api.rewards("p_1");
    await api.goal("p_1");
    expect(calls).toEqual(["/api/jams/j%201/entries", "/api/projects/p_1/rewards", "/api/projects/p_1/goal"]);
  });
  it("fall back to labelled fixtures when the route is missing", async () => {
    setApiDeps({ fetch: notFound, fixtures: true });
    expect(await api.jamEntries("j")).toMatchObject({ ok: true, fixture: true });
    expect(await api.rewards("p")).toMatchObject({ ok: true, fixture: true, data: [{ id: "r_snake2048_supporter" }] });
    expect(await api.goal("p")).toMatchObject({ ok: true, fixture: true, data: { amountCents: 50000 } });
    expect(await api.feed()).toMatchObject({ ok: true, fixture: true });
  });
});

describe("PersonaSwitcher filter", () => {
  it("hides seeded voters but keeps Mia, Sam, Dev", () => {
    const users = [
      { id: "u_voter_1", role: "member" }, { id: "u_member", role: "member" }, { id: "u_supporter", role: "supporter" },
      { id: "u_dev", role: "developer" }, { id: "u_voter_11", role: "member" },
    ];
    expect(users.filter(isPersona).map((u) => u.id)).toEqual(["u_member", "u_supporter", "u_dev"]);
  });
});
