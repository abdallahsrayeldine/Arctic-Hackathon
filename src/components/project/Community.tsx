"use client";
import { useState } from "react";
import type { ProjectView } from "../../contracts/api";
import { PRICES } from "../../contracts/rules";
import { api } from "../../web/api";
import type { DevlogItem } from "../../web/api";
import { useAction } from "../../web/hooks";
import { Badge, Button, Card, Empty, Field, Money, Notice, Textarea } from "../ui";
import { demoUrl, newestPublishedBeta } from "./helpers";

export function AccessBadges({ access }: { access: ProjectView["access"] }) {
  const items: [string, boolean][] = [
    ["Backer", access.backer], ["Stable builds", access.stable], ["Beta builds", access.beta], ["Sandbox play", access.sandbox],
  ];
  const any = items.some(([, v]) => v);
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Your access">
      {items.map(([label, on]) => <Badge key={label} tone={on ? "teal" : "neutral"}>{on ? label : `${label}: no`}</Badge>)}
      {any && <span className="text-sm font-semibold text-teal">You have access</span>}
    </div>
  );
}

function when(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

export function Devlogs({ logs, canSeeBackers }: { logs: DevlogItem[]; canSeeBackers: boolean }) {
  // Render only what the server returned. A backers-only entry marked locked is shown as a lock card, never its body.
  const visible = logs.filter((l) => l.visibility === "public" || !l.locked);
  const lockedCount = logs.filter((l) => l.visibility === "backers" && l.locked).length;
  const hasBackerLog = logs.some((l) => l.visibility === "backers" && !l.locked);
  const showLock = lockedCount > 0 || (!canSeeBackers && !hasBackerLog);
  return (
    <Card title="Devlogs">
      {visible.length === 0 && !showLock && <Empty title="No devlogs yet" />}
      <ul className="space-y-3">
        {visible.map((l) => (
          <li key={l.id} className="rounded-lg border border-line bg-surface-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-ink">{l.title}</h4>
              <span className="flex items-center gap-2 text-xs text-muted">
                {l.visibility === "backers" && <Badge tone="amber">backers only</Badge>}{when(l.createdAt)}
              </span>
            </div>
            <p className="mt-1 whitespace-pre-wrap text-muted">{l.body}</p>
          </li>
        ))}
        {showLock && (
          <li className="rounded-lg border border-dashed border-amber/40 bg-amber-dim p-3">
            <p className="font-semibold text-amber">Backers only</p>
            <p className="text-sm text-muted">
              {lockedCount > 1 ? `${lockedCount} devlogs are` : "Some devlogs may be"} reserved for backers. Back this project (from <Money cents={PRICES.backerMin} />) to read them.
            </p>
          </li>
        )}
      </ul>
    </Card>
  );
}

export function ReportButton({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const report = useAction((r: string) => api.reportProject(projectId, r));
  const sent = report.data !== null && !report.error;

  async function submit() {
    const text = reason.trim();
    if (text.length < 3 || text.length > 500) { setLocalError("Describe the problem in 3 to 500 characters."); return; }
    setLocalError(null);
    const r = await report.run(text);
    if (r.ok) { setOpen(false); setReason(""); }
  }

  return (
    <div>
      {sent && <div className="mt-2"><Notice tone="success">Report sent. Thank you.</Notice></div>}
      {!open && <Button variant="ghost" className="mt-2" onClick={() => { setOpen(true); setLocalError(null); report.reset(); }}>Report this project</Button>}
      {open && (
        <div className="mt-2 space-y-3 rounded-lg border border-line bg-surface-2 p-3">
          <p className="font-semibold text-ink">Report: no right to share this code/assets</p>
          <Field label="Reason (required)" hint="3 to 500 characters. Do not include secrets.">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required />
          </Field>
          {localError && <Notice tone="error">{localError}</Notice>}
          {report.error && <Notice tone="error">{report.error}</Notice>}
          <div className="flex gap-2">
            <Button variant="danger" loading={report.pending} disabled={reason.trim().length < 3} onClick={() => void submit()}>Send report</Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function DemoFrame({ releaseId }: { releaseId: string }) {
  const src = demoUrl(releaseId);
  if (!src) return null;
  return (
    <Card title="Try the free demo">
      <p className="mb-3 text-sm text-muted">Runs on a separate origin; checked build. The frame is sandboxed (scripts only, no cookies or storage of this site).</p>
      <iframe title="Free demo" src={src} sandbox="allow-scripts" referrerPolicy="no-referrer"
        className="h-96 w-full rounded-lg border border-line bg-black" />
      <a href={src} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm text-teal hover:underline">Open the demo in a new tab</a>
    </Card>
  );
}

/** Releases come from ProjectView.releases (published ones, newest first). Never from browser state. */
export function publishedReleases(project: ProjectView) {
  return project.releases ?? [];
}

export function PlayCard({ project }: { project: ProjectView }) {
  const releases = publishedReleases(project);
  const q = `?p=${encodeURIComponent(project.id)}`;

  if (!project.access.sandbox) {
    return (
      <Card title="Play the beta">
        <div className="mb-2 flex items-center gap-2"><Badge tone="amber">Premium</Badge><Badge>locked</Badge></div>
        <p className="text-muted">
          Premium (<Money cents={PRICES.premium} /> / month) lets you play and test beta builds in our sandbox. Other tiers cannot start a sandbox.
        </p>
      </Card>
    );
  }
  const newest = newestPublishedBeta(releases.map((r) => ({ ...r, published: true })));
  return (
    <Card title="Play the beta" action={<Badge tone="teal">Premium: sandbox access</Badge>}>
      {newest ? (
        <div className="space-y-2">
          <p className="text-muted">Newest published beta: version {newest.version}.</p>
          <Button href={`/play/${encodeURIComponent(newest.id)}${q}`}>Play beta {newest.version}</Button>
        </div>
      ) : releases.length === 0 ? (
        <Empty title="No published release yet" hint="The developer has not published a release for this project." />
      ) : (
        <Empty title="No published beta yet" hint="Only stable releases are published so far." />
      )}
    </Card>
  );
}

export function StableBuilds({ project }: { project: ProjectView }) {
  const stable = publishedReleases(project).filter((r) => r.stage === "stable");
  if (!project.access.stable || stable.length === 0) return null;
  return (
    <Card title="Stable builds">
      <ul className="space-y-1">
        {stable.map((r) => (
          <li key={r.id} className="flex items-center gap-2 text-sm">
            <span className="font-semibold text-ink">v{r.version}</span><Badge tone="teal">stable</Badge><Badge>checked</Badge>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">Included with your access. The developer shares how to run it.</p>
    </Card>
  );
}
