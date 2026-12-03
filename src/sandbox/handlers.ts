// Owner: Agent 4. Handler factories for release/play routes; deps are injected so tests need no network.
import { Body, type ReleaseView } from "../contracts/api";
import { userIdFrom } from "../contracts/session";
import type { CoreService } from "../contracts/core";
import type { Release } from "../contracts/types";
import { getCore } from "../core";
import { getCommerce } from "../commerce";
import { getIntel } from "../intel";
import { parseRepoUrl, parseSubdir } from "./validate";
import { newStore, runAgentTest, runCheck, type ReleaseDeps } from "./release";
import { play, type PlayBoxes, type PlayDeps } from "./play";
import { TestReport, toReportView } from "./report";

const json = (status: number, body: unknown) => Response.json(body, { status });
const ok = (data: unknown, status = 200) => json(status, { ok: true, data });
const err = (status: number, code: string, message: string) => json(status, { ok: false, error: { code, message } });

export interface HandlerDeps extends ReleaseDeps {
  background: (fn: () => Promise<void>) => void;
  boxes: PlayBoxes; demoOrigin: string; now: () => number;
}

async function persistedReport(d: HandlerDeps, id: string) {
  const r = await d.core.getTestReport(id).catch(() => null);
  const parsed = r ? TestReport.safeParse(r.json) : null;
  return parsed?.success ? parsed.data : null;
}

async function viewOf(d: HandlerDeps, rel: Release, withReport: boolean): Promise<ReleaseView> {
  return {
    id: rel.id, version: rel.version, stage: rel.stage, checkStatus: rel.checkStatus, published: rel.published,
    report: withReport ? toReportView(d.store.reports.get(rel.id) ?? (await persistedReport(d, rel.id)), d.store.findings.get(rel.id) ?? []) : null,
  };
}

/** The caller's developer record when they own the project, else a ready error response. */
async function owner(core: CoreService, req: Request, projectId: string): Promise<{ res: Response } | { dev: { id: string }; uid: string }> {
  const uid = userIdFrom(req);
  if (!uid || !(await core.getUser(uid))) return { res: err(401, "unauthenticated", "Pick a persona first.") };
  const dev = await core.getDeveloperByUser(uid);
  const project = await core.getProject(projectId);
  if (!project) return { res: err(404, "not_found", "Project not found.") };
  if (!dev || dev.id !== project.developerId) return { res: err(403, "forbidden", "Only the project's developer can do this.") };
  return { dev, uid };
}

export function createHandlers(d: HandlerDeps) {
  const running = new Set<string>();
  return {
    async create(req: Request): Promise<Response> {
      let raw: unknown;
      try { raw = await req.json(); } catch { return err(400, "bad_request", "Invalid JSON."); }
      const p = Body.release.safeParse(raw);
      const projectId = (raw as { projectId?: unknown } | null)?.projectId;
      if (typeof projectId !== "string") return err(400, "bad_request", "projectId is required.");
      const o = await owner(d.core, req, projectId);
      if ("res" in o) return o.res;
      if (!p.success) return err(400, "bad_request", "Invalid release: confirm you have the right to share the code and assets.");
      const project = (await d.core.getProject(projectId))!;
      if (!project.rightsConfirmed && p.data.rightsConfirmed !== true) return err(400, "rights_required", "Confirm the right to share the code and assets.");
      if (!parseRepoUrl(p.data.repoUrl)) return err(400, "bad_repo", "Use a https://github.com/<owner>/<repo> URL.");
      if (parseSubdir(p.data.subdir) === null) return err(400, "bad_subdir", "Invalid subdirectory.");
      const rel = await d.core.createRelease({ projectId, version: p.data.version, stage: p.data.stage, repoUrl: p.data.repoUrl, subdir: p.data.subdir });
      d.background(() => runCheck(d, rel.id));
      return ok(await viewOf(d, rel, true), 201);
    },

    async get(req: Request, id: string): Promise<Response> {
      const uid = userIdFrom(req);
      if (!uid || !(await d.core.getUser(uid))) return err(401, "unauthenticated", "Pick a persona first.");
      const rel = await d.core.getRelease(id);
      if (!rel) return err(404, "not_found", "Release not found.");
      const project = await d.core.getProject(rel.projectId);
      const dev = await d.core.getDeveloperByUser(uid);
      const isOwner = !!project && !!dev && dev.id === project.developerId;
      if (!isOwner && !rel.published) return err(404, "not_found", "Release not found.");
      return ok(await viewOf(d, rel, isOwner));
    },

    async test(req: Request, id: string): Promise<Response> {
      const rel = await d.core.getRelease(id);
      if (!rel) return err(404, "not_found", "Release not found.");
      const o = await owner(d.core, req, rel.projectId);
      if ("res" in o) return o.res;
      if (rel.checkStatus !== "passed") return err(409, "not_checked", "The release must pass its check before an agent test.");
      if (running.has(id)) return err(409, "already_running", "An agent test is already running for this release.");
      running.add(id);
      let r: Awaited<ReturnType<typeof runAgentTest>>;
      try {
        // Quota is charged after the sandbox is created; any later failure refunds it.
        let charged = false;
        try {
          r = await runAgentTest(d, rel, async () => { const ok = (await d.core.consumeQuota(o.dev.id, "agentTest", 1)).ok; charged = charged || ok; return ok; });
        } catch (e) {
          if (charged) await d.core.refundQuota(o.dev.id, "agentTest", 1).catch(() => {});
          throw e;
        }
        if (!r.ok && charged) await d.core.refundQuota(o.dev.id, "agentTest", 1).catch(() => {});
      } finally { running.delete(id); }
      if (!r.ok && r.code === "quota_exceeded") return err(429, "quota_exceeded", "No agent tests left this month.");
      if (!r.ok && r.code === "agent_unavailable") return err(503, "agent_unavailable", "Agent test not available live: the sandbox provider's Claude login has expired. No test was run and your test allowance was returned.");
      if (!r.ok) return err(502, r.code, r.code === "invalid_report" ? "The test agent produced an invalid report." : "The agent test could not run.");
      return ok(await viewOf(d, (await d.core.getRelease(id)) ?? rel, true));
    },

    async play(req: Request, releaseId: string): Promise<Response> {
      const r = await play(d as PlayDeps, userIdFrom(req), releaseId);
      return r.ok ? ok(r.view) : err(r.status, r.code, r.message);
    },
  };
}

const g = globalThis as unknown as { __releaseHandlers?: ReturnType<typeof createHandlers> };
export function defaultHandlers() {
  return (g.__releaseHandlers ??= createHandlers({
    core: getCore(), boat: getIntel().boat, commerce: getCommerce(), store: newStore(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    setupTimeoutMs: 5 * 60_000, pollMs: 3000, testTimeoutMs: 5 * 60_000,
    background: (fn) => { void fn().catch(() => {}); },
    boxes: new Map(), demoOrigin: process.env.DEMO_ORIGIN || "http://localhost:4001", now: () => Date.now(),
  }));
}
