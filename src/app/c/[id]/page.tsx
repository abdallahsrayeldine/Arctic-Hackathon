"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { api } from "../../../web/api";
import { useApi } from "../../../web/hooks";
import { progressPercent } from "../../../web/format";
import type { IdeaView, ProjectView } from "../../../contracts/api";
import {
  Badge, Button, Card, Empty, ErrorState, FixtureBadge, Loading, Money, Page, PageHeader, ProgressBar,
} from "../../../components/ui";
import { VoteButton } from "../../../components/community/VoteButton";
import { IdeaRadar } from "../../../components/community/IdeaRadar";
import { NewIdeaForm } from "../../../components/community/NewIdeaForm";

function ProjectCard({ p }: { p: ProjectView }) {
  return (
    <Link href={`/p/${p.id}`} className="block rounded-xl border border-line bg-bg p-4 transition hover:border-amber">
      <div className="font-pixel text-ink">{p.name}</div>
      <p className="mt-1 line-clamp-2 text-sm text-muted">{p.summary}</p>
      {p.goal && (
        <div className="mt-3">
          <ProgressBar tone="teal" percent={progressPercent(p.goal.raisedCents, p.goal.amountCents)} />
          <div className="mt-1 text-xs text-muted">
            <Money cents={p.goal.raisedCents} /> of <Money cents={p.goal.amountCents} /> for {p.goal.title}
          </div>
        </div>
      )}
    </Link>
  );
}

export default function CommunityPage() {
  const params = useParams<{ id: string }>();
  const communityId = decodeURIComponent(String(params?.id ?? ""));
  const communities = useApi(() => api.communities(), []);
  const ideas = useApi(() => api.ideas(communityId), [communityId]);
  const projects = useApi(() => api.projects({ communityId }), [communityId]);
  const me = useApi(() => api.currentUser(), []);
  const [patches, setPatches] = useState<Record<string, IdeaView>>({});

  const community = communities.data?.find((c) => c.id === communityId);
  const list = (ideas.data ?? [])
    .map((i) => patches[i.id] ?? i)
    .sort((a, b) => b.votes - a.votes || a.title.localeCompare(b.title));

  if (communities.loading && !communities.data) return <Page><Loading label="Loading community" /></Page>;
  if (communities.error && !communities.data) return <Page><ErrorState message={communities.error} onRetry={communities.reload} /></Page>;
  if (!community) {
    return (
      <Page>
        <Empty title="Community not found" hint={`No community with id "${communityId}".`}
          action={<Button href="/" variant="ghost">Back to communities</Button>} />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        title={community.name}
        subtitle={community.description}
        back={{ href: "/", label: "All communities" }}
        actions={<><FixtureBadge show={communities.fixture || ideas.fixture} /><Button href={`/jams?c=${encodeURIComponent(communityId)}`} variant="ghost">Merge Jams</Button></>}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <section>
            <h2 className="font-pixel mb-3 text-xl">Ideas</h2>
            {ideas.loading && !ideas.data && <Loading label="Loading ideas" />}
            {ideas.error && <ErrorState message={ideas.error} onRetry={ideas.reload} />}
            {!ideas.loading && !ideas.error && list.length === 0 && (
              <Empty title="No ideas yet" hint="Post the first idea below." />
            )}
            <ul className="space-y-3">
              {list.map((idea) => (
                <li key={idea.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface p-4">
                  <div className="min-w-0 flex-1">
                    <Link href={`/idea/${idea.id}?c=${encodeURIComponent(communityId)}`} className="font-pixel text-lg text-ink hover:text-amber">
                      {idea.title}
                    </Link>
                    <p className="mt-1 line-clamp-2 text-muted">{idea.body}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                      {idea.projectId && <Badge tone="teal">has a project</Badge>}
                      <Link href={`/idea/${idea.id}?c=${encodeURIComponent(communityId)}`} className="text-amber">Discuss, research, adopt &rarr;</Link>
                    </div>
                  </div>
                  <VoteButton idea={idea} compact onChange={(v) => setPatches((p) => ({ ...p, [v.id]: v }))} />
                </li>
              ))}
            </ul>
          </section>

          <NewIdeaForm communityId={communityId} signedIn={!!me.data} onCreated={ideas.reload} />
          <IdeaRadar communityId={communityId} />
        </div>

        <aside className="space-y-6">
          <Card title="Projects here" action={<FixtureBadge show={projects.fixture} />}>
            {projects.loading && !projects.data && <Loading label="Loading projects" />}
            {projects.error && <ErrorState message={projects.error} onRetry={projects.reload} />}
            {!projects.loading && !projects.error && (projects.data ?? []).length === 0 && (
              <p className="text-muted">No projects yet. A developer can adopt an idea as a project from its page.</p>
            )}
            <div className="space-y-3">
              {(projects.data ?? []).map((p) => <ProjectCard key={p.id} p={p} />)}
            </div>
          </Card>
          <Card title="Merge Jams">
            <p className="mb-3 text-muted">Themed jams with entries and one vote per member. Badge and featured spot only, no money.</p>
            <Button href={`/jams?c=${encodeURIComponent(communityId)}`} variant="ghost">See Merge Jams</Button>
          </Card>
        </aside>
      </div>
    </Page>
  );
}
