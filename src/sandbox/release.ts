// Owner: Agent 4. Release creation, check pipeline and agent test. All deps injected.
import type { CoreService } from "../contracts/core";
import type { CommerceService } from "../contracts/commerce";
import type { Release } from "../contracts/types";
import type { BoatClient, SandboxInfo } from "./boat";
import { buildCheckSetupScript } from "./validate";
import { mockReport, parseReport, type TestReportT } from "./report";
import { parseSubdir } from "./validate";
import { SMOKE_REPORT_PATH, SMOKE_SCRIPT, SMOKE_SCRIPT_PATH } from "./smoke";

export interface ReleaseStore { findings: Map<string, string[]>; reports: Map<string, TestReportT> }
export const newStore = (): ReleaseStore => ({ findings: new Map(), reports: new Map() });

export interface ReleaseDeps {
  core: CoreService; boat: BoatClient; commerce: CommerceService; store: ReleaseStore;
  sleep: (ms: number) => Promise<void>;
  setupTimeoutMs: number; pollMs: number; testTimeoutMs: number;
}

export const CHECK_NETWORK = { mode: "allow" as const, allow: ["github.com", "registry.npmjs.org", "*.githubusercontent.com"] };
const TTL_NOTE = { check: "release-check", test: "agent-test" };

async function waitSetup(d: ReleaseDeps, id: string): Promise<SandboxInfo> {
  const end = Date.now() + d.setupTimeoutMs;
  for (;;) {
    const s = await d.boat.get(id);
    if (s.setupStatus === "done" || s.setupStatus === "failed") return s;
    if (Date.now() >= end) throw new Error("setup timed out");
    await d.sleep(d.pollMs);
  }
}
async function cleanup(d: ReleaseDeps, id: string | null) {
  if (!id) return;
  try { await d.boat.stop(id); } catch { /* ignore */ }
  try { await d.boat.remove(id); } catch { /* ignore */ }
}

/** Counts high/critical findings in `npm audit --json` output. Throws on unparseable non-empty input (fail closed). */
export function auditSeverity(raw: string): { high: number; critical: number } {
  if (!raw.trim()) return { high: 0, critical: 0 };
  const j = JSON.parse(raw);
  const v = j?.metadata?.vulnerabilities;
  if (v && typeof v === "object") return { high: Number(v.high) || 0, critical: Number(v.critical) || 0 };
  if (j?.error) throw new Error("audit error");
  return { high: 0, critical: 0 };
}

export async function runCheck(d: ReleaseDeps, releaseId: string): Promise<void> {
  const { core, boat } = d;
  let boxId: string | null = null;
  const findings: string[] = [];
  try {
    const rel = await core.getRelease(releaseId);
    if (!rel) return;
    const project = await core.getProject(rel.projectId);
    if (!project) throw new Error("project missing");
    await core.updateRelease(releaseId, { checkStatus: "running", published: false });
    const mock = boat.mode === "mock";
    const box = await boat.create({
      labels: { purpose: TTL_NOTE.check, release: releaseId },
      setupScript: buildCheckSetupScript({ repoUrl: rel.repoUrl, subdir: rel.subdir }),
      network: CHECK_NETWORK,
    });
    boxId = box.id;
    await core.saveSandboxRun({ releaseId, boatId: box.id, state: "check", url: null });
    let blocked = false;
    if (mock) {
      findings.push("[MOCK - nothing was scanned] Boat is not configured; this is a labelled mock pass.");
    } else {
      const setup = await waitSetup(d, box.id);
      if (setup.setupStatus === "failed") { findings.push("Setup failed: the repository could not be cloned or installed."); blocked = true; }
      else {
        let secrets = "";
        try { secrets = await boat.readFile(box.id, "/home/user/secrets.txt"); } catch { findings.push("Secret scan result missing."); blocked = true; }
        const files = secrets.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 20);
        if (files.length) { blocked = true; for (const f of files) findings.push(`Possible leaked secret in ${f.slice(0, 200)}`); }
        let audit = "";
        let hasPkg = false;
        try { await boat.readFile(box.id, "/home/user/has_pkg"); hasPkg = true; } catch { /* no package.json */ }
        try { audit = await boat.readFile(box.id, "/home/user/audit.json"); } catch { /* handled below */ }
        try {
          if (hasPkg && !audit.trim()) throw new Error("audit missing");
          const a = auditSeverity(audit);
          if (a.critical || a.high) { blocked = true; findings.push(`npm audit: ${a.critical} critical, ${a.high} high`); }
        } catch { blocked = true; findings.push("npm audit output could not be read."); }
        if (!blocked) findings.push("Checked: no leaked-secret patterns and no high/critical npm audit findings.");
      }
    }
    d.store.findings.set(releaseId, findings);
    if (blocked) { await core.updateRelease(releaseId, { checkStatus: "needs_fixes", published: false }); return; }
    await core.updateRelease(releaseId, { checkStatus: "passed", published: true });
    await core.addFeedItem({ projectId: rel.projectId, type: "release", title: `${project.name} ${rel.version} (${rel.stage}) released`, url: null });
    try { await d.commerce.openSubscriptionTiers(rel.projectId); }
    catch { findings.push("Tiers could not be opened yet; try again."); }
  } catch {
    findings.push("The check could not run.");
    d.store.findings.set(releaseId, findings);
    try { await core.updateRelease(releaseId, { checkStatus: "needs_fixes", published: false }); } catch { /* ignore */ }
  } finally {
    await cleanup(d, boxId);
  }
}

export type TestResult = { ok: true; report: TestReportT; mock: boolean } | { ok: false; code: "invalid_report" | "test_failed" | "quota_exceeded" | "agent_unavailable" };

/** Release smoke test (scripted, no AI). `charge` is called after the sandbox exists (so a failed create costs nothing); returning false aborts with quota_exceeded. */
export async function runAgentTest(d: ReleaseDeps, rel: Release, charge?: () => Promise<boolean>): Promise<TestResult> {
  const { boat, core } = d;
  if (boat.mode === "mock") {
    // Mock reports are shown but never persisted, so they cannot pass as a real test.
    if (charge && !(await charge())) return { ok: false, code: "quota_exceeded" };
    const report = mockReport();
    d.store.reports.set(rel.id, report);
    return { ok: true, report, mock: true };
  }
  let boxId: string | null = null;
  try {
    const box = await boat.create({ labels: { purpose: TTL_NOTE.test, release: rel.id }, setupScript: buildCheckSetupScript({ repoUrl: rel.repoUrl, subdir: rel.subdir }), network: CHECK_NETWORK });
    boxId = box.id;
    if (charge && !(await charge())) return { ok: false, code: "quota_exceeded" };
    const setup = await waitSetup(d, box.id);
    if (setup.setupStatus === "failed") return { ok: false, code: "test_failed" };
    const sub = parseSubdir(rel.subdir);
    if (sub === null) return { ok: false, code: "test_failed" };
    // Fixed script, no model: the test never needs an AI login. Developer files are only served and parsed, never run.
    await boat.writeFile(box.id, SMOKE_SCRIPT_PATH, SMOKE_SCRIPT);
    await boat.exec(box.id, `python3 ${SMOKE_SCRIPT_PATH} '/home/user/repo${sub ? `/${sub}` : ""}'`, { timeoutSeconds: 90 });
    let raw: string;
    try { raw = await boat.readFile(box.id, SMOKE_REPORT_PATH); } catch { return { ok: false, code: "test_failed" }; }
    const parsed = parseReport(raw);
    if (!parsed.ok) return { ok: false, code: "invalid_report" };
    d.store.reports.set(rel.id, parsed.report);
    await core.saveTestReport({ releaseId: rel.id, promptId: null, json: parsed.report });
    return { ok: true, report: parsed.report, mock: false };
  } catch {
    return { ok: false, code: "test_failed" };
  } finally {
    await cleanup(d, boxId);
  }
}
