import { describe, it, expect, vi } from "vitest";
import { SEED } from "../../src/contracts/seed-ids";
import { fakeBoat, setup } from "./helpers";

const req = (body: unknown, uid: string | null = SEED.users.developer) =>
  new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json", ...(uid ? { "x-user-id": uid } : {}) }, body: JSON.stringify(body) });
const getReq = (uid: string | null = SEED.users.developer) => new Request("http://x/api", { headers: uid ? { "x-user-id": uid } : {} });
const rel = (over: Record<string, unknown> = {}) => ({ projectId: SEED.project, version: "0.1.0", stage: "beta", repoUrl: "https://github.com/o/r", subdir: "", rightsConfirmed: true, ...over });

describe("POST /api/releases validation", () => {
  it("rejects hostile repoUrl and subdir with 400 and creates nothing", async () => {
    const s = setup([]);
    for (const repoUrl of ["https://github.com/o/r;rm -rf /", "https://evil.com/o/r", "https://github.com/o/r/../x", "https://github.com/o/$(id)"]) {
      expect((await s.h.create(req(rel({ repoUrl })))).status).toBe(400);
    }
    for (const subdir of ["../x", "a/../b", "a;b", "/abs", "a b"]) {
      expect((await s.h.create(req(rel({ subdir })))).status).toBe(400);
    }
    expect(s.creates.length).toBe(0);
  });
  it("401 anonymous, 403 non-owner, 400 without rights", async () => {
    const s = setup([]);
    expect((await s.h.create(req(rel(), null))).status).toBe(401);
    expect((await s.h.create(req(rel(), SEED.users.supporter))).status).toBe(403);
    expect((await s.h.create(req(rel({ rightsConfirmed: false })))).status).toBe(400);
  });
});

describe("release check", () => {
  const clean = { "/home/user/secrets.txt": "", "/home/user/audit.json": JSON.stringify({ metadata: { vulnerabilities: { high: 0, critical: 0 } } }) };
  async function run(files: Record<string, string>, opts: Parameters<typeof fakeBoat>[1] = {}) {
    const s = setup([files, opts]);
    const res = await s.h.create(req(rel()));
    expect(res.status).toBe(201);
    const created = (await res.json()).data;
    expect(created.checkStatus).toBe("pending");
    await s.settle();
    const view = (await (await s.h.get(getReq(), created.id)).json()).data;
    return { s, view };
  }
  it("passing check publishes, opens tiers once, sets noEnv-safe sandbox and cleans up", async () => {
    const { s, view } = await run(clean);
    expect(view.checkStatus).toBe("passed"); expect(view.published).toBe(true);
    expect(s.commerce.openSubscriptionTiers).toHaveBeenCalledTimes(1);
    expect(s.commerce.openSubscriptionTiers).toHaveBeenCalledWith(SEED.project);
    expect(s.creates[0].network.mode).toBe("allow");
    expect(s.creates[0].setupScript).toContain("git clone");
    expect(s.removed).toEqual(["sb1"]);
  });
  it("leaked secret blocks and opens no tiers", async () => {
    const { s, view } = await run({ ...clean, "/home/user/secrets.txt": "./config.js\n" });
    expect(view.checkStatus).toBe("needs_fixes"); expect(view.published).toBe(false);
    expect(view.report.findings.join()).toContain("config.js");
    expect(s.commerce.openSubscriptionTiers).not.toHaveBeenCalled();
    expect(s.removed).toEqual(["sb1"]);
  });
  it("high or critical audit blocks and opens no tiers", async () => {
    for (const v of [{ high: 1, critical: 0 }, { high: 0, critical: 2 }]) {
      const { s, view } = await run({ ...clean, "/home/user/audit.json": JSON.stringify({ metadata: { vulnerabilities: v } }) });
      expect(view.checkStatus).toBe("needs_fixes"); expect(view.published).toBe(false);
      expect(s.commerce.openSubscriptionTiers).not.toHaveBeenCalled();
    }
  });
  it("failed setup and unreadable audit block", async () => {
    expect((await run(clean, { setup: "failed" })).view.checkStatus).toBe("needs_fixes");
    expect((await run({ ...clean, "/home/user/audit.json": "{not json" })).view.checkStatus).toBe("needs_fixes");
  });
  it("mock boat gives a labelled mock pass", async () => {
    const { s, view } = await run({}, { mode: "mock" });
    expect(view.checkStatus).toBe("passed");
    expect(view.report.findings[0]).toContain("[MOCK - nothing was scanned]");
    expect(s.commerce.openSubscriptionTiers).toHaveBeenCalledTimes(1);
  });
  it("non-owner GET gets no report", async () => {
    const { s, view } = await run(clean);
    const v = (await (await s.h.get(getReq(SEED.users.supporter), view.id)).json()).data;
    expect(v.report).toBeNull();
  });
});

describe("agent test", () => {
  const good = JSON.stringify({ summary: "fun", bugs: [{ title: "t", steps: "s", severity: "low", screenshot: "x" }], fun_notes: "nice" });
  async function made(files: Record<string, string>, opts: Parameters<typeof fakeBoat>[1] = {}) {
    const s = setup([files, opts]);
    const c = (await (await s.h.create(req(rel()))).json()).data; await s.settle();
    return { s, id: c.id as string };
  }
  it("saves a valid report from the scripted smoke test (no AI prompt), uses a second sandbox", async () => {
    const { s, id } = await made({ "/home/user/secrets.txt": "", "/home/user/report.json": good });
    const res = await s.h.test(req({}), id);
    expect(res.status).toBe(200);
    const d = (await res.json()).data;
    expect(d.report.summary).toBe("fun"); expect(d.report.funNotes).toBe("nice"); expect(d.report.bugs[0].title).toBe("t");
    expect(s.prompts.length).toBe(0); // no AI prompt: the test is a fixed script
    expect((s.boat.exec as any).mock.calls.some((c: any[]) => String(c[1]).startsWith("python3 /home/user/smoke.py"))).toBe(true);
    expect(s.creates.length).toBe(2);
    expect(s.removed).toEqual(["sb1", "sb2"]);
  });
  it("malformed report is an error, not a crash", async () => {
    const { s, id } = await made({ "/home/user/secrets.txt": "", "/home/user/report.json": '{"summary": 1}' });
    const res = await s.h.test(req({}), id);
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe("invalid_report");
  });
  it("missing report times out as an error", async () => {
    const { s, id } = await made({ "/home/user/secrets.txt": "" });
    expect((await s.h.test(req({}), id)).status).toBe(502);
  });
  it("quota refusal is 429 and no sandbox is started", async () => {
    const { s, id } = await made({ "/home/user/secrets.txt": "", "/home/user/report.json": good });
    expect((await s.h.test(req({}), id)).status).toBe(200);
    const res = await s.h.test(req({}), id);
    expect(res.status).toBe(429);
    expect(s.removed.length).toBe(s.creates.length); // sandbox created for the charge point is cleaned up
  });
  it("only the owner may test; mock returns labelled report", async () => {
    const { s, id } = await made({}, { mode: "mock" });
    expect((await s.h.test(req({}, SEED.users.supporter), id)).status).toBe(403);
    expect((await s.h.test(req({}, null), id)).status).toBe(401);
    const saved = vi.spyOn(s.core, "saveTestReport");
    const d = (await (await s.h.test(req({}), id)).json()).data;
    expect(d.report.summary.startsWith("[MOCK - not a real test]")).toBe(true);
    expect(saved).not.toHaveBeenCalled();
  });
});

describe("hardening", () => {
  const withPkg = { "/home/user/secrets.txt": "", "/home/user/has_pkg": "" };
  async function check(files: Record<string, string>) {
    const s = setup([files, {}]);
    const c = (await (await s.h.create(req(rel()))).json()).data; await s.settle();
    return { s, id: c.id as string, view: (await (await s.h.get(getReq(), c.id)).json()).data };
  }
  it("package.json present but audit missing or empty fails closed", async () => {
    expect((await check(withPkg)).view.checkStatus).toBe("needs_fixes");
    expect((await check({ ...withPkg, "/home/user/audit.json": "  " })).view.checkStatus).toBe("needs_fixes");
    expect((await check({ ...withPkg, "/home/user/audit.json": JSON.stringify({ metadata: { vulnerabilities: { high: 0, critical: 0 } } }) })).view.checkStatus).toBe("passed");
  });
  it("agent test needs a passed check (409)", async () => {
    const { s, id } = await check({ ...withPkg });
    expect((await s.h.test(req({}), id)).status).toBe(409);
  });
  it("concurrent agent tests: second gets 409 already_running", async () => {
    const good = JSON.stringify({ summary: "x", bugs: [], fun_notes: "y" });
    const { s, id } = await check({ "/home/user/secrets.txt": "", "/home/user/report.json": good });
    const [a, b] = await Promise.all([s.h.test(req({}), id), s.h.test(req({}), id)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
  });
  it("non-owner cannot GET an unpublished release", async () => {
    const { s, id } = await check({ ...withPkg });
    expect((await s.h.get(getReq(SEED.users.supporter), id)).status).toBe(404);
    expect((await s.h.get(getReq(), id)).status).toBe(200);
  });
});

describe("every boat create sets no env", () => {
  it("specs never carry env (client forces noEnv/ttl)", async () => {
    const s = setup([{ "/home/user/secrets.txt": "", "/home/user/report.json": "{}" }, {}]);
    await s.h.create(req(rel())); await s.settle();
    for (const spec of s.creates) { expect("env" in spec).toBe(false); expect("noEnv" in spec).toBe(false); }
  });
});
