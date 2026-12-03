"use client";
import { useState, type FormEvent } from "react";
import { api } from "../../web/api";
import { useAction, useApi } from "../../web/hooks";
import { Button, Card, Empty, ErrorState, FixtureBadge, Loading, Notice, Textarea } from "../ui";
import { formatWhen } from "./ResearchGroups";

export function Comments({ ideaId }: { ideaId: string }) {
  const list = useApi(() => api.comments(ideaId), [ideaId]);
  const add = useAction((b: string) => api.addComment(ideaId, b));
  const [body, setBody] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    const r = await add.run(body.trim());
    if (r.ok) { setBody(""); list.reload(); }
  }
  const items = list.data ?? [];
  return (
    <Card title={`Comments (${items.length})`} action={<FixtureBadge show={list.fixture} />}>
      {list.loading && !list.data && <Loading label="Loading comments" />}
      {list.error && <ErrorState message={list.error} onRetry={list.reload} />}
      {!list.loading && !list.error && items.length === 0 && <Empty title="No comments yet" hint="Start the discussion." />}
      <ul className="mb-4 space-y-3">
        {items.map((c) => (
          <li key={c.id} className="rounded-lg border border-line bg-bg p-3">
            <div className="text-sm text-muted">
              <span className="font-semibold text-ink">{String(c.userName ?? c.authorName ?? "Member")}</span>
              {c.createdAt && <> &middot; {formatWhen(c.createdAt)}</>}
            </div>
            <p className="mt-1 whitespace-pre-wrap text-ink">{c.body}</p>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="space-y-3">
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a comment" aria-label="Add a comment" maxLength={2000} />
        <div className="flex items-center gap-3">
          <Button type="submit" loading={add.pending} disabled={!body.trim()}>Comment</Button>
          <FixtureBadge show={add.fixture} />
        </div>
        {add.error && <Notice tone="error">{add.error} Use the persona switcher to pick a member.</Notice>}
      </form>
    </Card>
  );
}
