"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "../../web/api";
import { useApi } from "../../web/hooks";
import { Badge, Card, Empty, ErrorState, FixtureBadge, Loading, Notice, Page, PageHeader } from "../../components/ui";
import { CreateJam } from "../../components/jams/CreateJam";
import { JamEntries, StatusBadge } from "../../components/jams/JamEntries";

const fmt = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
};

function JamsView() {
  const communityId = useSearchParams().get("c") ?? undefined;
  const jams = useApi(() => api.jams(communityId), [communityId]);
  const [selected, setSelected] = useState<string | null>(null);
  const list = jams.data ?? [];
  const current = list.find((j) => j.id === selected) ?? list[0];

  return (
    <Page>
      <PageHeader title="Merge Jams" subtitle="Themed build events. Members vote for entries. Badge and featured spot only, no money." />
      {communityId && <div className="mb-4"><Badge tone="amber">filtered by community</Badge></div>}
      {jams.fixture && <div className="mb-4"><Notice tone="warn">Showing fixture data: the jams API was not reachable.</Notice></div>}
      <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
        <div className="space-y-6">
          <Card title="Jams" action={<FixtureBadge show={jams.fixture} />}>
            {jams.loading && !jams.data && <Loading label="Loading jams" />}
            {jams.error && <ErrorState message={jams.error} onRetry={jams.reload} />}
            {jams.data && list.length === 0 && <Empty title="No jams yet" hint="A community creator can start one below." />}
            {list.length > 0 && (
              <ul className="space-y-3">
                {list.map((j) => (
                  <li key={j.id}>
                    <button type="button" onClick={() => setSelected(j.id)} aria-pressed={current?.id === j.id}
                      className={`w-full rounded-xl border p-4 text-left transition hover:bg-surface-2 ${current?.id === j.id ? "border-amber bg-surface-2" : "border-line"}`}>
                      <div className="flex items-start justify-between gap-3">
                        <span className="font-semibold text-ink">{j.theme}</span>
                        <StatusBadge status={j.status} />
                      </div>
                      <p className="mt-1 text-sm text-muted">{fmt(j.startsAt)} to {fmt(j.endsAt)}</p>
                      <p className="text-sm text-muted">{j.entryCount ?? j.entries?.length ?? 0} entries</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <CreateJam defaultCommunityId={communityId} onCreated={jams.reload} />
        </div>
        <div>
          {current ? <JamEntries key={current.id} jam={current} onChanged={jams.reload} /> : (
            <Empty title="Select a jam" hint="Entries and voting show up here." />
          )}
        </div>
      </div>
    </Page>
  );
}

export default function JamsPage() {
  return (
    <Suspense fallback={<Page><Loading label="Loading jams" /></Page>}>
      <JamsView />
    </Suspense>
  );
}
