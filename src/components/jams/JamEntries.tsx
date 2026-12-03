"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "../../web/api";
import type { JamEntryItem, JamItem } from "../../web/api";
import { useAction, useApi } from "../../web/hooks";
import { Badge, Button, Card, Empty, ErrorState, Loading, Notice, Select } from "../ui";

function EntryRow({ jam, entry, open, onVoted }: { jam: JamItem; entry: JamEntryItem; open: boolean; onVoted: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(entry.voted === true);

  async function onVote() {
    setPending(true);
    setError(null);
    const r = await api.voteJam(jam.id, entry.projectId);
    setPending(false);
    if (r.ok) {
      setDone(true);
      onVoted();
    } else if (r.error.code === "already_voted") {
      // HTTP 409: this member already voted on this entry, so show it as voted, not as an error.
      setDone(true);
    } else {
      setError(r.error.message);
    }
  }

  return (
    <li className="space-y-2 rounded-xl border border-line bg-surface-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/p/${encodeURIComponent(entry.projectId)}`} className="text-lg font-semibold text-amber hover:underline">
            {entry.projectName || entry.projectId}
          </Link>
          <p className="text-sm text-muted">{entry.votes ?? 0} {(entry.votes ?? 0) === 1 ? "vote" : "votes"}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="teal" loading={pending} disabled={!open || done} onClick={onVote}
            title={open ? undefined : "Voting is only open while the jam is open"}>
            {done ? "Voted" : "Vote"}
          </Button>
        </div>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </li>
  );
}

function EnterJam({ jam, onEntered }: { jam: JamItem; onEntered: () => void }) {
  const mine = useApi(() => api.projects({ mine: true }), []);
  const [projectId, setProjectId] = useState("");
  const enter = useAction(() => api.enterJam(jam.id, projectId));
  const eligible = (mine.data ?? []).filter((p) => p.communityId === jam.communityId);

  async function onEnter() {
    if (!projectId) return;
    const r = await enter.run();
    if (r.ok) {
      setProjectId("");
      onEntered();
    }
  }

  return (
    <Card title="Enter with a project">
      {mine.loading && !mine.data && <Loading label="Loading your projects" />}
      {mine.error && <Notice tone="warn">Developers only: switch to the Dev persona to enter a project. ({mine.error})</Notice>}
      {mine.data && eligible.length === 0 && (
        <p className="text-muted">You have no project in this community yet. Create one from an idea first.</p>
      )}
      {mine.data && eligible.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <Select aria-label="Project to enter" className="max-w-xs" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Choose a project</option>
            {eligible.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <Button loading={enter.pending} disabled={!projectId || jam.status === "ended" || jam.status === "upcoming"} onClick={onEnter}>
            Enter jam
          </Button>
        </div>
      )}
      {jam.status && jam.status !== "open" && <p className="mt-2 text-sm text-muted">Entries are only accepted while the jam is open.</p>}
      {enter.error && <div className="mt-3"><Notice tone="error">{enter.error}</Notice></div>}
      {enter.data !== null && <div className="mt-3"><Notice tone="success">Your project is entered.</Notice></div>}
    </Card>
  );
}

export function JamEntries({ jam, onChanged }: { jam: JamItem; onChanged: () => void }) {
  const entries = useApi(() => api.jamEntries(jam.id), [jam.id]);
  const open = jam.status === "open";
  const refresh = () => { entries.reload(); onChanged(); };

  return (
    <div className="space-y-4">
      <Card title={`Entries: ${jam.theme}`}>
        {entries.loading && !entries.data && <Loading label="Loading entries" />}
        {entries.error && <ErrorState message={entries.error} onRetry={entries.reload} />}
        {entries.data && entries.data.length === 0 && (
          <Empty title="No entries yet" hint={open ? "Developers can enter a project below." : "This jam has no entries."} />
        )}
        {entries.data && entries.data.length > 0 && (
          <ul className="space-y-3">
            {entries.data.map((e) => <EntryRow key={e.projectId} jam={jam} entry={e} open={open} onVoted={entries.reload} />)}
          </ul>
        )}
        <p className="mt-3 text-sm text-muted">One vote per member per entry. Badge and featured spot only, no money.</p>
      </Card>
      <EnterJam jam={jam} onEntered={refresh} />
    </div>
  );
}

export function StatusBadge({ status }: { status?: string }) {
  if (status === "open") return <Badge tone="teal">open</Badge>;
  if (status === "upcoming") return <Badge tone="amber">upcoming</Badge>;
  if (status === "ended") return <Badge>ended</Badge>;
  return null;
}
