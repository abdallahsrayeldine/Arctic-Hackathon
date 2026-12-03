"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ProjectView } from "../../contracts/api";
import { PRICES } from "../../contracts/rules";
import type { DevlogItem } from "../../web/api";
import { knownReleases } from "../../web/releases-store";
import { Badge, Button, Card, Empty, Field, Input, Money, Notice, Textarea } from "../ui";
import { demoUrl } from "./helpers";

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

const REPORTS_KEY = "mergeyard.reports";

export function ReportButton({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit() {
    try {
      const list = JSON.parse(localStorage.getItem(REPORTS_KEY) ?? "[]") as unknown;
      const arr = Array.isArray(list) ? list : [];
      arr.push({ projectId, reason: "no right to share this code/assets", note: note.trim().slice(0, 500), at: new Date().toISOString() });
      localStorage.setItem(REPORTS_KEY, JSON.stringify(arr.slice(-50)));
      setDone(true); setOpen(false); setNote(""); setError(null);
    } catch {
      setError("Could not store the report in this browser.");
    }
  }

  return (
    <div>
      {done && <Notice tone="success">Report recorded locally in this demo. There is no moderation backend yet, so nobody has been notified.</Notice>}
      {!open && <Button variant="ghost" className="mt-2" onClick={() => { setOpen(true); setDone(false); }}>Report this project</Button>}
      {open && (
        <div className="mt-2 space-y-3 rounded-lg border border-line bg-surface-2 p-3">
          <p className="font-semibold text-ink">Report: no right to share this code/assets</p>
          <Field label="Details (optional)" hint="Recorded locally in this demo only. Do not include secrets.">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </Field>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex gap-2">
            <Button variant="danger" onClick={submit}>Send report</Button>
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

export function PlayCard({ projectId, access }: { projectId: string; access: ProjectView["access"] }) {
  const router = useRouter();
  const [rid, setRid] = useState("");
  const releases = typeof window === "undefined" ? [] : knownReleases(projectId).filter((r) => r.stage === "beta");
  const newest = releases.length ? releases[releases.length - 1]! : null;
  const q = `?p=${encodeURIComponent(projectId)}`;

  if (!access.sandbox) {
    return (
      <Card title="Play the beta">
        <div className="mb-2 flex items-center gap-2"><Badge tone="amber">Premium</Badge><Badge>locked</Badge></div>
        <p className="text-muted">
          Premium (<Money cents={PRICES.premium} /> / month) lets you play and test beta builds in our sandbox. Other tiers cannot start a sandbox.
        </p>
      </Card>
    );
  }
  return (
    <Card title="Play the beta" action={<Badge tone="teal">Premium: sandbox access</Badge>}>
      {newest ? (
        <div className="space-y-2">
          <p className="text-muted">Newest beta known in this browser: version {newest.version}.</p>
          <Button href={`/play/${encodeURIComponent(newest.id)}${q}`}>Play beta {newest.version}</Button>
        </div>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (rid.trim()) router.push(`/play/${encodeURIComponent(rid.trim())}${q}`); }}>
          <p className="text-muted">No beta release is known in this browser. Paste the release id from the developer.</p>
          <Field label="Release id"><Input value={rid} onChange={(e) => setRid(e.target.value)} placeholder="rel_..." /></Field>
          <Button type="submit" disabled={!rid.trim()}>Open sandbox</Button>
        </form>
      )}
      <p className="mt-3 text-xs text-muted">Release list: releases created in this browser (a documented workaround; there is no list route yet).</p>
    </Card>
  );
}
