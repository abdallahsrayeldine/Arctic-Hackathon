import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createFakeCore } from "../../src/core/fake";
import { HttpError, fail, ok, parseBody, requireDeveloper, requireUser, route } from "../../src/core/http";
import { SEED } from "../../src/contracts/seed-ids";

const core = createFakeCore();
const req = (init: RequestInit & { uid?: string } = {}) =>
  new Request("http://x/api", { method: "POST", ...init, headers: { ...(init.uid ? { "x-user-id": init.uid } : {}), ...(init.headers as object) } });

describe("http envelope", () => {
  it("ok and fail follow the contract", async () => {
    expect(await ok({ a: 1 }).json()).toEqual({ ok: true, data: { a: 1 } });
    const r = fail("nope", "No.", 404);
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ ok: false, error: { code: "nope", message: "No." } });
  });
  it("route converts HttpError and hides unexpected errors", async () => {
    const a = await route(async () => { throw new HttpError(403, "forbidden", "Not yours."); })(req(), {});
    expect(a.status).toBe(403);
    const b = await route(async () => { throw new Error("db password leaked"); })(req(), {});
    expect(b.status).toBe(500);
    expect(JSON.stringify(await b.json())).not.toContain("leaked");
  });
});

describe("auth helpers", () => {
  it("requireUser: 401 without or with an unknown persona", async () => {
    await expect(requireUser(req(), core)).rejects.toMatchObject({ status: 401 });
    await expect(requireUser(req({ uid: "ghost" }), core)).rejects.toMatchObject({ status: 401 });
    expect((await requireUser(req({ uid: SEED.users.member }), core)).id).toBe(SEED.users.member);
  });
  it("requireUser reads the my_uid cookie", async () => {
    const r = req({ headers: { cookie: `a=b; my_uid=${SEED.users.member}` } });
    expect((await requireUser(r, core)).id).toBe(SEED.users.member);
  });
  it("requireDeveloper: 403 for a member, ok for the developer", async () => {
    await expect(requireDeveloper(req({ uid: SEED.users.member }), core)).rejects.toMatchObject({ status: 403 });
    expect((await requireDeveloper(req({ uid: SEED.users.developer }), core)).developer.id).toBe(SEED.developer);
  });
});

describe("parseBody", () => {
  const schema = z.object({ name: z.string().min(3) });
  it("returns parsed data", async () => {
    expect(await parseBody(req({ body: JSON.stringify({ name: "abcd" }) }), schema)).toEqual({ name: "abcd" });
  });
  it("400 on bad JSON and on schema errors", async () => {
    await expect(parseBody(req({ body: "{nope" }), schema)).rejects.toMatchObject({ status: 400, code: "bad_json" });
    await expect(parseBody(req({ body: JSON.stringify({ name: "a" }) }), schema)).rejects.toMatchObject({ status: 400, code: "invalid_body" });
  });
});
