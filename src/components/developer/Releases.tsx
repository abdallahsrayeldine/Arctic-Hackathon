"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../web/api";
import { useAction, useApi } from "../../web/hooks";
import { knownReleases, rememberRelease, type KnownRelease } from "../../web/releases-store";
import type { ReleaseView } from "../../contracts/api";
import { Badge, Button, Field, FixtureBadge, Input, Loading, Notice, Select } from "../ui";

const statusTone = { pending: "neutral", running: "amber", passed: "teal", needs_fixes: "red" } as const;
const statusLabel = { pending: "check pending", running: "check running", passed: "check passed", needs_fixes: "needs fixes" } as const;

function ReleaseReport({ report }: { report: NonNullable<ReleaseView["report"]> }) {
  return (
    <div className="space-y-3 rounded-lg border border-line bg-bg p-4 text-sm">
      <p>{report.summary}</p>
      {report.bugs.length > 0 && (
        <div>
          <div className="mb-1 font-semibold">Bugs</div>
          <ul className="space-y-2">
            {report.bugs.map((b, i) => (
              <li key={i} className="rounded-md border border-line bg-surface-2 p-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{b.title}</span>
                  <Badge tone={b.severity === "high" || b.severity === "critical" ? "red" : "amber"}>{b.severity}</Badge>
                </div>
                <div className="text-muted">Steps: {b.steps}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {report.funNotes && (
        <div><div className="mb-1 font-semibold">Fun notes</div><p className="text-muted">{report.funNotes}</p></div>
      )}
      {report.findings.length > 0 && (
        <div>
          <div className="mb-1 font-semibold">Findings</div>
          <ul className="list-disc space-y-1 pl-5 text-muted">{report.findings.map((f, i) => <li key={i}>{f}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

function ReleaseItem({ known }: { known: KnownRelease }) {
  const rel = useApi(() => api.release(known.id), [known.id]);
  const test = useAction(() => api.testRelease(known.id));
  const r = rel.data;
  const active = r?.checkStatus === "pending" || r?.checkStatus === "running";

  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => rel.reload(), 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  async function runTest() {
    const res = await test.run();
    if (res.ok) rel.reload();
  }

  return (
    <li className="space-y-3 rounded-xl border border-line bg-surface-2 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display text-lg">v{r?.version ?? known.version}</span>
        <Badge tone={(r?.stage ?? known.stage) === "stable" ? "teal" : "violet"}>{r?.stage ?? known.stage}</Badge>
        {r && <Badge tone={statusTone[r.checkStatus]}>{statusLabel[r.checkStatus]}</Badge>}
        {r && <Badge tone={r.published ? "teal" : "neutral"}>{r.published ? "published" : "not published"}</Badge>}
        <FixtureBadge show={rel.fixture || test.fixture} />
      </div>
      {rel.loading && !r && <Loading label="Loading release" />}
      {rel.error && <Notice tone="error">{rel.error}</Notice>}
      {r?.checkStatus === "needs_fixes" && (
        <Notice tone="error">Publishing is blocked: the release check found problems. Fix them and create a new release.</Notice>
      )}
      {active && <Notice tone="info">The release check is {r?.checkStatus}. This view refreshes automatically.</Notice>}
      {r?.report ? <ReleaseReport report={r.report} /> : r && !active && <p className="text-sm text-muted">No report yet.</p>}
      {test.error && <Notice tone="error">{test.error}</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" loading={test.pending} onClick={runTest}>Run agent test</Button>
        <Button variant="ghost" onClick={() => rel.reload()}>Refresh</Button>
        <Button variant="teal" href={`/play/${encodeURIComponent(known.id)}`}>Play</Button>
        <span className="text-sm text-muted">Playing in the sandbox needs a Premium entitlement, even for the owner.</span>
      </div>
    </li>
  );
}

function ReleaseForm({ projectId, onCreated }: { projectId: string; onCreated: (r: KnownRelease) => void }) {
  const [version, setVersion] = useState("0.1.0");
  const [stage, setStage] = useState<"beta" | "stable">("beta");
  const [repoUrl, setRepoUrl] = useState("");
  const [subdir, setSubdir] = useState("");
  const [rights, setRights] = useState(false);
  const create = useAction((b: Parameters<typeof api.createRelease>[0]) => api.createRelease(b));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!rights) return;
    const res = await create.run({ projectId, version: version.trim(), stage, repoUrl: repoUrl.trim(), subdir: subdir.trim(), rightsConfirmed: true });
    if (res.ok) {
      const k: KnownRelease = { id: res.data.id, projectId, version: res.data.version, stage: res.data.stage };
      rememberRelease(k);
      onCreated(k);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-line bg-bg p-4">
      <div className="flex items-center gap-2">
        <h4 className="font-semibold">New release</h4>
        <FixtureBadge show={create.fixture} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Version"><Input value={version} onChange={(e) => setVersion(e.target.value)} required /></Field>
        <Field label="Stage">
          <Select value={stage} onChange={(e) => setStage(e.target.value as "beta" | "stable")}>
            <option value="beta">beta</option>
            <option value="stable">stable</option>
          </Select>
        </Field>
        <Field label="Repository URL"><Input type="url" value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} required placeholder="https://github.com/you/game" /></Field>
        <Field label="Subdirectory" hint="Optional, if the build lives in a subfolder."><Input value={subdir} onChange={(e) => setSubdir(e.target.value)} /></Field>
      </div>
      <label className="flex items-start gap-3 rounded-lg border border-line bg-surface-2 p-3 text-sm">
        <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-0.5 h-5 w-5 accent-amber" required />
        <span>I have the right to distribute this build (code and assets).</span>
      </label>
      {create.error && <Notice tone="error">{create.error}</Notice>}
      {create.data && <Notice tone="success">Release created. The check runs next; see the list below.</Notice>}
      <Button type="submit" loading={create.pending} disabled={!rights || !version.trim() || !repoUrl.trim()}>Create release</Button>
    </form>
  );
}

export function ProjectReleases({ projectId }: { projectId: string }) {
  const [list, setList] = useState<KnownRelease[]>([]);
  useEffect(() => { setList(knownReleases(projectId)); }, [projectId]);

  return (
    <div className="space-y-4">
      <ReleaseForm projectId={projectId} onCreated={() => setList(knownReleases(projectId))} />
      <div>
        <h4 className="mb-1 font-semibold">Releases</h4>
        <p className="mb-2 text-xs text-muted">Releases created in this browser (workaround until a releases list route exists).</p>
        {list.length === 0 ? (
          <p className="text-sm text-muted">No releases created in this browser yet.</p>
        ) : (
          <ul className="space-y-3">{list.map((k) => <ReleaseItem key={k.id} known={k} />)}</ul>
        )}
      </div>
    </div>
  );
}
