"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "../../../web/api";
import { useAction, useApi } from "../../../web/hooks";
import { Badge, Button, Card, ErrorState, FixtureBadge, Loading, Notice, Page, PageHeader } from "../../../components/ui";
import { BackerCard, GoalCard, RewardsCard, TierCard } from "../../../components/project/Funding";
import { AccessBadges, DemoFrame, Devlogs, PlayCard, ReportButton } from "../../../components/project/Community";

export default function ProjectPage() {
  const params = useParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0]! : params.id;
  const project = useApi(() => api.project(id), [id]);
  const devlogs = useApi(() => api.devlogs(id), [id]);
  const follow = useAction(() => api.follow(id));
  const [following, setFollowing] = useState(false);
  const loadedFollowing = project.data?.following;
  useEffect(() => { if (loadedFollowing !== undefined) setFollowing(loadedFollowing); }, [loadedFollowing]);

  if (project.loading && !project.data) return <Page><Loading label="Loading project" /></Page>;
  if (project.error || !project.data) return <Page><ErrorState message={project.error ?? "Project not found."} onRetry={project.reload} /></Page>;
  const p = project.data;

  async function toggleFollow() {
    const r = await follow.run();
    if (r.ok) setFollowing(r.data.following);
  }

  return (
    <Page>
      <PageHeader
        back={{ href: `/c/${encodeURIComponent(p.communityId)}`, label: "Back to community" }}
        title={p.name}
        subtitle={p.summary}
        actions={
          <>
            <FixtureBadge show={project.fixture || devlogs.fixture} />
            <Button variant={following ? "ghost" : "teal"} loading={follow.pending} onClick={toggleFollow}>
              {following ? "Following (click to unfollow)" : "Follow"}
            </Button>
          </>
        }
      />
      {follow.error && <div className="mb-4"><Notice tone="error">{follow.error}</Notice></div>}
      <div className="mb-6"><AccessBadges access={p.access} /></div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <GoalCard goal={p.goal} />
          <BackerCard project={p} />
          <div className="grid gap-6 md:grid-cols-2">
            <TierCard project={p} kind="beta" />
            <TierCard project={p} kind="premium" />
          </div>
          {devlogs.loading && !devlogs.data ? <Loading label="Loading devlogs" /> :
            devlogs.error ? <ErrorState message={devlogs.error} onRetry={devlogs.reload} /> :
            <Devlogs logs={devlogs.data ?? []} canSeeBackers={p.access.backer} />}
        </div>
        <div className="space-y-6">
          <RewardsCard rewards={p.rewards} />
          <PlayCard projectId={p.id} access={p.access} />
          {p.demoReleaseId && <DemoFrame releaseId={p.demoReleaseId} />}
          <Card title="Rights">
            <p className="text-sm text-muted">
              Paid tiers, free demos and sandbox builds need the developer&apos;s right to share the code and assets. If you think that is missing, report it.
            </p>
            <ReportButton projectId={p.id} />
            <div className="mt-3"><Link href="/" className="text-sm text-muted hover:text-amber">All communities</Link></div>
          </Card>
          {p.access.sandbox && <Badge tone="teal">Premium supporter</Badge>}
        </div>
      </div>
    </Page>
  );
}
