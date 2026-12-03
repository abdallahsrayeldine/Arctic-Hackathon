"use client";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useApi } from "../../../web/hooks";
import type { IdeaView } from "../../../contracts/api";
import { Badge, Button, ErrorState, FixtureBadge, Loading, Page, PageHeader } from "../../../components/ui";
import { findIdea } from "../../../components/community/findIdea";
import { VoteButton } from "../../../components/community/VoteButton";
import { Comments } from "../../../components/community/Comments";
import { PulsePanel } from "../../../components/community/PulsePanel";
import { DeveloperFinder } from "../../../components/community/DeveloperFinder";
import { AdoptForm } from "../../../components/community/AdoptForm";

function IdeaContent() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const ideaId = decodeURIComponent(String(params?.id ?? ""));
  const hint = search.get("c");
  const found = useApi(() => findIdea(ideaId, hint), [ideaId, hint]);
  const [local, setLocal] = useState<IdeaView | null>(null);

  if (found.loading && !found.data) return <Page><Loading label="Finding idea" /></Page>;
  if (found.error || !found.data) {
    return (
      <Page>
        <ErrorState message={found.error ?? "Idea not found."} onRetry={found.reload} />
        <div className="mt-4"><Button href="/" variant="ghost">Back to communities</Button></div>
      </Page>
    );
  }
  const idea = local && local.id === found.data.id ? local : found.data;

  return (
    <Page>
      <PageHeader
        title={idea.title}
        back={{ href: `/c/${idea.communityId}`, label: "Back to community" }}
        actions={<FixtureBadge show={found.fixture} />}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-6">
          <section className="rounded-xl border border-line bg-surface p-5">
            <p className="whitespace-pre-wrap text-lg text-ink">{idea.body}</p>
            <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
              <VoteButton idea={idea} onChange={setLocal} />
              {idea.projectId && (
                <div className="flex items-center gap-3">
                  <Badge tone="teal">a developer adopted this</Badge>
                  <Button href={`/p/${idea.projectId}`} variant="teal">Open the project</Button>
                </div>
              )}
            </div>
          </section>
          <PulsePanel ideaId={idea.id} />
          <Comments ideaId={idea.id} />
        </div>
        <aside className="space-y-6">
          <DeveloperFinder defaultQuery={idea.title} />
          {!idea.projectId && <AdoptForm idea={idea} />}
        </aside>
      </div>
    </Page>
  );
}

export default function IdeaPage() {
  return (
    <Suspense fallback={<Page><Loading label="Loading idea" /></Page>}>
      <IdeaContent />
    </Suspense>
  );
}
