"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "../../web/api";
import { useAction, useApi } from "../../web/hooks";
import { formatMoney } from "../../web/format";
import type { ProjectView } from "../../contracts/api";
import { Badge, Button, Card, Empty, ErrorState, FixtureBadge, Loading, Notice } from "../ui";
import { ProjectReleases } from "./Releases";
import { ProjectTools } from "./ProjectTools";

function ProjectRow({ p, onChanged }: { p: ProjectView; onChanged: () => void }) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const open = useAction(() => api.openBackerTier(p.id));
  const hasBacker = p.tiers.some((t) => t.kind === "backer");

  async function openTier() {
    const r = await open.run();
    if (r.ok) onChanged();
  }

  return (
    <li className="space-y-4 rounded-xl border border-line bg-surface-2 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/p/${encodeURIComponent(p.id)}`} className="text-lg font-semibold text-amber hover:underline">{p.name}</Link>
          <p className="text-sm text-muted">{p.summary}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {p.tiers.map((t) => <Badge key={t.kind} tone="teal">{t.kind} {formatMoney(t.priceCents)}</Badge>)}
            {p.tiers.length === 0 && <Badge>no tiers open</Badge>}
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          {!hasBacker && <Button loading={open.pending} onClick={openTier}>Open Backer tier</Button>}
          <FixtureBadge show={open.fixture} />
        </div>
      </div>
      {open.error && <Notice tone="error">{open.error}</Notice>}
      {open.data !== null && <Notice tone="success">Backer tier opened (pay what you want, minimum {formatMoney(300)}).</Notice>}
      <div>
        <Button variant="ghost" type="button" aria-expanded={toolsOpen} onClick={() => setToolsOpen((v) => !v)}>
          {toolsOpen ? "Hide goal, rewards and devlogs" : "Goal, rewards and devlogs"}
        </Button>
        {toolsOpen && <div className="mt-3"><ProjectTools project={p} onChanged={onChanged} /></div>}
      </div>
      <ProjectReleases projectId={p.id} />
    </li>
  );
}

export function ProjectsPanel() {
  const projects = useApi(() => api.projects({ mine: true }), []);
  return (
    <Card title="Your projects" action={<FixtureBadge show={projects.fixture} />}>
      {projects.loading && !projects.data && <Loading label="Loading projects" />}
      {projects.error && <ErrorState message={projects.error} onRetry={projects.reload} />}
      {projects.data && projects.data.length === 0 && (
        <Empty title="No projects yet" hint="Create a project from an idea in a community." action={<Button href="/">Browse communities</Button>} />
      )}
      {projects.data && projects.data.length > 0 && (
        <ul className="space-y-4">{projects.data.map((p) => <ProjectRow key={p.id} p={p} onChanged={projects.reload} />)}</ul>
      )}
    </Card>
  );
}
