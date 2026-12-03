"use client";
import { useState } from "react";
import { api } from "../../web/api";
import { useAction, useApi } from "../../web/hooks";
import { Button, Card, Field, FixtureBadge, Input, Notice, Select } from "../ui";

export function CreateJam({ defaultCommunityId, onCreated }: { defaultCommunityId?: string; onCreated: () => void }) {
  const communities = useApi(() => api.communities(), []);
  const [communityId, setCommunityId] = useState(defaultCommunityId ?? "");
  const [theme, setTheme] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const create = useAction((b: { communityId: string; theme: string; startsAt: string; endsAt: string }) => api.createJam(b));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    const cid = communityId || communities.data?.[0]?.id || "";
    const s = new Date(startsAt);
    const en = new Date(endsAt);
    if (!cid) return setLocalError("Choose a community.");
    if (theme.trim().length < 2) return setLocalError("Theme needs at least 2 characters.");
    if (Number.isNaN(s.getTime()) || Number.isNaN(en.getTime())) return setLocalError("Choose a start and an end time.");
    if (en <= s) return setLocalError("The end must be after the start.");
    const r = await create.run({ communityId: cid, theme: theme.trim(), startsAt: s.toISOString(), endsAt: en.toISOString() });
    if (r.ok) {
      setTheme("");
      setStartsAt("");
      setEndsAt("");
      onCreated();
    }
  }

  return (
    <Card title="Create jam" action={<FixtureBadge show={create.fixture} />}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Community" hint="Only the community's creator can start a jam.">
          <Select value={communityId || communities.data?.[0]?.id || ""} onChange={(e) => setCommunityId(e.target.value)} disabled={!communities.data}>
            {(communities.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Theme">
          <Input value={theme} maxLength={120} placeholder="Merge two classic games into one" onChange={(e) => setTheme(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts"><Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></Field>
          <Field label="Ends"><Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} /></Field>
        </div>
        <p className="text-sm text-muted">Badge and featured spot only, no money.</p>
        {communities.error && <Notice tone="error">{communities.error}</Notice>}
        {localError && <Notice tone="error">{localError}</Notice>}
        {create.error && <Notice tone="error">{create.error}</Notice>}
        {create.data !== null && !create.error && <Notice tone="success">Jam created.</Notice>}
        <Button type="submit" loading={create.pending}>Create jam</Button>
      </form>
    </Card>
  );
}
