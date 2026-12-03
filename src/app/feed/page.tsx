"use client";
import Link from "next/link";
import { api } from "../../web/api";
import { useApi } from "../../web/hooks";
import { Badge, Button, Card, Empty, ErrorState, FixtureBadge, Loading, Notice, Page, PageHeader } from "../../components/ui";

const fmt = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
};
const time = (iso?: string) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? 0 : t;
};

export default function FeedPage() {
  const feed = useApi(() => api.feed(), []);
  const items = [...(feed.data ?? [])].sort((a, b) => time(b.createdAt) - time(a.createdAt));

  return (
    <Page>
      <PageHeader title="Your feed" subtitle="Devlogs and updates from the projects you follow, newest first." />
      {feed.fixture && <div className="mb-4"><Notice tone="warn">Showing fixture data: the feed API was not reachable.</Notice></div>}
      <Card title="Followed projects" action={<FixtureBadge show={feed.fixture} />}>
        {feed.loading && !feed.data && <Loading label="Loading feed" />}
        {feed.error && (
          <div className="space-y-3">
            <Notice tone="warn">The feed is for signed-in members. Use the persona switcher in the top bar to pick Mia, Sam or Dev.</Notice>
            <ErrorState message={feed.error} onRetry={feed.reload} />
          </div>
        )}
        {feed.data && items.length === 0 && (
          <Empty title="Follow a project to see its devlogs" hint="Open a project and press Follow." action={<Button href="/">Browse communities</Button>} />
        )}
        {items.length > 0 && (
          <ul className="space-y-3">
            {items.map((it, i) => (
              <li key={it.id ?? `${it.projectId}-${i}`} className="rounded-xl border border-line bg-surface-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="teal">{it.type ?? "update"}</Badge>
                  {it.projectId ? (
                    <Link href={`/p/${encodeURIComponent(it.projectId)}`} className="font-semibold text-amber hover:underline">
                      {it.projectName || it.projectId}
                    </Link>
                  ) : <span className="font-semibold text-ink">{it.projectName}</span>}
                  <span className="ml-auto text-sm text-muted">{fmt(it.createdAt)}</span>
                </div>
                <p className="mt-2 text-ink">{it.title}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Page>
  );
}
