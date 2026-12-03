// Owner: Agent 4. Agent test report validation. The report comes from a sandbox run by untrusted code: validate everything.
import { z } from "zod";
import type { ReleaseView } from "../contracts/api";

const str = (n: number) => z.string().max(n);
export const TestReport = z.object({
  summary: str(2000),
  bugs: z.array(z.object({ title: str(200), steps: str(1000), severity: str(20), screenshot: str(500).optional().nullable() })).max(20),
  fun_notes: str(2000),
});
export type TestReportT = z.infer<typeof TestReport>;

export function parseReport(raw: string): { ok: true; report: TestReportT } | { ok: false } {
  if (raw.length > 100_000) return { ok: false };
  let j: unknown;
  try { j = JSON.parse(raw); } catch { return { ok: false }; }
  const r = TestReport.safeParse(j);
  return r.success ? { ok: true, report: r.data } : { ok: false };
}

export function mockReport(): TestReportT {
  return { summary: "[MOCK - not a real test] No real agent test was run: boat/Claude Code not configured.", bugs: [], fun_notes: "[mock] no play notes." };
}

export function toReportView(report: TestReportT | null, findings: string[]): ReleaseView["report"] {
  if (!report && findings.length === 0) return null;
  return {
    summary: report?.summary ?? "",
    bugs: (report?.bugs ?? []).map((b) => ({ title: b.title, steps: b.steps, severity: b.severity })),
    funNotes: report?.fun_notes ?? "",
    findings,
  };
}
