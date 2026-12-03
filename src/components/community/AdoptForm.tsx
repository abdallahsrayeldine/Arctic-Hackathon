"use client";
import { useState, type FormEvent } from "react";
import { api } from "../../web/api";
import { useAction, useApi } from "../../web/hooks";
import type { IdeaView } from "../../contracts/api";
import { Button, Card, Field, FixtureBadge, Input, Loading, Notice, Textarea } from "../ui";

/** "Adopt as project": developers turn an idea into a project. */
export function AdoptForm({ idea }: { idea: IdeaView }) {
  const me = useApi(() => api.currentUser(), []);
  const create = useAction((b: Parameters<typeof api.createProject>[0]) => api.createProject(b));
  const [name, setName] = useState(idea.title);
  const [summary, setSummary] = useState(idea.body.slice(0, 280));
  const [repoUrl, setRepoUrl] = useState("");
  const isDev = me.data?.role === "developer";

  async function submit(e: FormEvent) {
    e.preventDefault();
    await create.run({ communityId: idea.communityId, ideaId: idea.id, name: name.trim(), summary: summary.trim(), repoUrl: repoUrl.trim() });
  }

  return (
    <Card title="Adopt as project" action={<FixtureBadge show={create.fixture} />}>
      {me.loading && !me.data && <Loading label="Checking persona" />}
      {!me.loading && !isDev && (
        <Notice tone="warn">
          Only developers can adopt an idea. {me.data ? `You are ${me.data.name} (${me.data.role}).` : "You are browsing as a visitor."} Switch to Dev in the top bar.
        </Notice>
      )}
      {isDev && !create.data && (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Project name"><Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} /></Field>
          <Field label="Summary"><Textarea value={summary} onChange={(e) => setSummary(e.target.value)} required /></Field>
          <Field label="Repository URL" hint="Public repo where the code lives, for example https://github.com/you/project">
            <Input type="url" value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} required placeholder="https://github.com/you/project" />
          </Field>
          <Button type="submit" loading={create.pending} disabled={name.trim().length < 2 || !summary.trim() || !repoUrl.trim()}>
            Adopt as project
          </Button>
          {create.error && <Notice tone="error">{create.error}</Notice>}
        </form>
      )}
      {create.data && (
        <div className="space-y-3">
          <Notice tone="success">Project &quot;{create.data.name}&quot; created.</Notice>
          <Button href={`/p/${create.data.id}`}>Open project</Button>
        </div>
      )}
    </Card>
  );
}
