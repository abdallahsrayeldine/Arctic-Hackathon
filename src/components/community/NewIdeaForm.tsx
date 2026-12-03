"use client";
import { useState, type FormEvent } from "react";
import { api } from "../../web/api";
import { useAction } from "../../web/hooks";
import { Button, Card, Field, FixtureBadge, Input, Notice, Textarea } from "../ui";

export function NewIdeaForm({ communityId, signedIn, onCreated }: { communityId: string; signedIn: boolean; onCreated: () => void }) {
  const create = useAction((b: { communityId: string; title: string; body: string }) => api.createIdea(b));
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setDone(null); setCode(null);
    const r = await create.run({ communityId, title: title.trim(), body: body.trim() });
    if (r.ok) {
      setDone(r.data.title); setTitle(""); setBody("");
      onCreated();
    } else setCode(r.error.code);
  }

  return (
    <Card title="New idea">
      <form onSubmit={submit} className="space-y-4">
        {!signedIn && <Notice tone="warn">You are browsing as a visitor. Pick a persona (Mia, Sam or Dev) in the top bar to post.</Notice>}
        <Field label="Title" hint="At least 3 characters.">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={120} placeholder="Tetris x Minesweeper" />
        </Field>
        <Field label="Describe the idea">
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} required maxLength={2000} placeholder="What should be merged, ported or revived, and why?" />
        </Field>
        <div className="flex items-center gap-3">
          <Button type="submit" loading={create.pending} disabled={title.trim().length < 3 || !body.trim()}>Post idea</Button>
          <FixtureBadge show={create.fixture} />
        </div>
        {create.error && (
          <Notice tone="error">
            {create.error}
            {(code === "unauthorized" || code === "unauthenticated" || /sign|persona|auth/i.test(create.error)) && " Use the persona switcher to pick a member first."}
          </Notice>
        )}
        {done && !create.error && <Notice tone="success">Posted &quot;{done}&quot;. It is in the list.</Notice>}
      </form>
    </Card>
  );
}
