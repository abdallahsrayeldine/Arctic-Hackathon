// Rights reports and the per-project release list: service logic on SQLite, plus the HTTP envelope.
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { Body } from "../../src/contracts/api";
import type { CoreService } from "../../src/contracts/core";
import { SEED } from "../../src/contracts/seed-ids";
import { createPrismaCore } from "../../src/core/prisma-core";
import { createReport, listReleases, MAX_REPORTS_PER_USER_PROJECT } from "../../src/core/services/reports";
import { closeDb, freshDb } from "./helpers";

const P = SEED.project;
const U = SEED.users;
const DAY = 86_400_000;

let db: PrismaClient;
let core: CoreService;

beforeEach(async () => {
  db = await freshDb();
  core = createPrismaCore(db);
});
afterAll(closeDb);

const mk = (version: string, stage: "beta" | "stable", published: boolean, ageMs = 0, checkStatus = "passed") =>
  db.release.create({ data: { projectId: P, version, stage, repoUrl: "https://github.com/x/y", subdir: "", checkStatus, published, createdAt: new Date(Date.now() - ageMs) } });

describe("Body.report", () => {
  it("trims and bounds the reason", () => {
    expect(Body.report.safeParse({ reason: "  no licence  " }).data).toEqual({ reason: "no licence" });
    expect(Body.report.safeParse({ reason: "ab" }).success).toBe(false);
    expect(Body.report.safeParse({ reason: "   a  " }).success).toBe(false);
    expect(Body.report.safeParse({ reason: "x".repeat(501) }).success).toBe(false);
    expect(Body.report.safeParse({ reason: "x".repeat(500) }).success).toBe(true);
    expect(Body.report.safeParse({}).success).toBe(false);
  });
});

describe("createReport", () => {
  it("stores a Report row and returns id and createdAt", async () => {
    const r = await createReport(db, U.member, P, "Uses assets without permission");
    expect(new Date(r.createdAt).toString()).not.toBe("Invalid Date");
    expect(await db.report.findUnique({ where: { id: r.id } })).toMatchObject({ projectId: P, userId: U.member, reason: "Uses assets without permission" });
  });

  it("parallel reports cannot beat the cap", async () => {
    const results = await Promise.allSettled(Array.from({ length: MAX_REPORTS_PER_USER_PROJECT + 3 }, (_, i) => createReport(db, U.member, P, `parallel ${i}`)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(MAX_REPORTS_PER_USER_PROJECT);
    expect(await db.report.count({ where: { projectId: P, userId: U.member } })).toBe(MAX_REPORTS_PER_USER_PROJECT);
  });

  it("404 for an unknown project; 429 after the per-user cap, other users unaffected", async () => {
    await expect(createReport(db, U.member, "nope", "reason")).rejects.toMatchObject({ status: 404, code: "not_found" });
    for (let i = 0; i < MAX_REPORTS_PER_USER_PROJECT; i++) await createReport(db, U.member, P, `reason ${i}`);
    await expect(createReport(db, U.member, P, "one more")).rejects.toMatchObject({ status: 429, code: "too_many_reports" });
    await expect(createReport(db, U.supporter, P, "my own report")).resolves.toHaveProperty("id");
    expect(await db.report.count({ where: { projectId: P } })).toBe(MAX_REPORTS_PER_USER_PROJECT + 1);
  });
});

describe("listReleases visibility", () => {
  it("owner sees every release, newest first, including unpublished and failed", async () => {
    const a = await mk("0.1.0", "beta", true, 3 * DAY);
    const b = await mk("0.2.0", "beta", false, 2 * DAY, "needs_fixes");
    const c = await mk("1.0.0", "stable", true, DAY);
    const list = await listReleases(db, core, P, U.developer);
    expect(list.map((r) => r.id)).toEqual([c.id, b.id, a.id]);
    expect(list[1]).toEqual({ id: b.id, version: "0.2.0", stage: "beta", checkStatus: "needs_fixes", published: false, report: null });
  });

  it("anonymous, a member without a tier, and another developer get []", async () => {
    await mk("0.1.0", "beta", true);
    await mk("1.0.0", "stable", true);
    await db.user.create({ data: { id: "u_dev2", name: "Other", role: "developer" } });
    await db.developer.create({ data: { id: "d_dev2", userId: "u_dev2" } });
    expect(await listReleases(db, core, P, null)).toEqual([]);
    expect(await listReleases(db, core, P, U.member)).toEqual([]);
    expect(await listReleases(db, core, P, "u_dev2")).toEqual([]);
  });

  it("a stable-only supporter sees published stable builds, never beta, never unpublished", async () => {
    await core.grantEntitlement(U.supporter, P, "backer", null);
    await mk("0.1.0", "beta", true, 3 * DAY);
    await mk("0.9.0", "stable", false, 2 * DAY);
    const stable = await mk("1.0.0", "stable", true, DAY);
    expect((await listReleases(db, core, P, U.supporter)).map((r) => r.id)).toEqual([stable.id]);
  });

  it("Beta Pass and Premium see published beta and stable; an expired entitlement sees nothing", async () => {
    const beta = await mk("0.1.0", "beta", true, 2 * DAY);
    const stable = await mk("1.0.0", "stable", true, DAY);
    await core.grantEntitlement(U.supporter, P, "premium", new Date(Date.now() + DAY));
    expect((await listReleases(db, core, P, U.supporter)).map((r) => r.id)).toEqual([stable.id, beta.id]);
    await core.grantEntitlement(U.supporter, P, "premium", new Date(Date.now() - DAY));
    expect(await listReleases(db, core, P, U.supporter)).toEqual([]);
  });

  it("Beta Pass sees beta and stable; a revoked entitlement sees nothing; equal timestamps keep a stable order", async () => {
    const same = new Date();
    const r1 = await db.release.create({ data: { projectId: P, version: "0.1.0", stage: "beta", repoUrl: "https://github.com/x/y", checkStatus: "passed", published: true, createdAt: same } });
    const r2 = await db.release.create({ data: { projectId: P, version: "0.2.0", stage: "stable", repoUrl: "https://github.com/x/y", checkStatus: "passed", published: true, createdAt: same } });
    await core.grantEntitlement(U.supporter, P, "beta", null);
    const ids = (await listReleases(db, core, P, U.supporter)).map((r) => r.id);
    expect(ids).toHaveLength(2);
    expect(ids).toEqual([r1.id, r2.id].sort().reverse()); // createdAt tie: id desc
    expect(await listReleases(db, core, P, U.supporter)).toEqual(await listReleases(db, core, P, U.supporter));
    await core.revokeEntitlement(U.supporter, P, "beta", null);
    expect(await listReleases(db, core, P, U.supporter)).toEqual([]);
  });

  it("404 for an unknown project", async () => {
    await expect(listReleases(db, core, "nope", U.developer)).rejects.toMatchObject({ status: 404 });
  });
});

describe("HTTP routes", () => {
  const g = globalThis as unknown as { __core?: CoreService; __prisma?: PrismaClient };
  const as = (uid: string | null, init: RequestInit = {}): RequestInit => ({ ...init, headers: { ...(uid ? { "x-user-id": uid } : {}), "content-type": "application/json" } });
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
  beforeEach(() => { g.__prisma = db; g.__core = core; });

  it("POST report: 201 for a member, 401 without a persona, 400 for a short reason, 404 for an unknown project", async () => {
    const route = await import("../../src/app/api/projects/[id]/report/route");
    const post = (uid: string | null, id: string, body: unknown) => route.POST(new Request("http://t/x", as(uid, { method: "POST", body: JSON.stringify(body) })), ctx(id));
    const created = await post(U.member, P, { reason: "no right to share the art" });
    expect(created.status).toBe(201);
    const j = await created.json();
    expect(j).toMatchObject({ ok: true, data: { id: expect.any(String), createdAt: expect.any(String) } });
    expect((await post(null, P, { reason: "valid reason" })).status).toBe(401);
    const bad = await post(U.member, P, { reason: "ab" });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.code).toBe("invalid_body");
    expect((await post(U.member, "nope", { reason: "valid reason" })).status).toBe(404);
  });

  it("GET releases: envelope, [] for a visitor, rows for the owner", async () => {
    const route = await import("../../src/app/api/projects/[id]/releases/route");
    await mk("0.1.0", "beta", true);
    const visitor = await (await route.GET(new Request("http://t/x"), ctx(P))).json();
    expect(visitor).toEqual({ ok: true, data: [] });
    const owner = await (await route.GET(new Request("http://t/x", as(U.developer)), ctx(P))).json();
    expect(owner.data).toHaveLength(1);
    expect(owner.data[0]).toMatchObject({ version: "0.1.0", stage: "beta", checkStatus: "passed", published: true, report: null });
    expect((await route.GET(new Request("http://t/x"), ctx("nope"))).status).toBe(404);
  });
});
