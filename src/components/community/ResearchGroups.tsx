"use client";
import type { ResearchView } from "../../contracts/api";
import { Badge, SourceList } from "../ui";

const order: ResearchView["items"][number]["group"][] = ["likes", "dislikes", "requests", "ideas", "developers"];
const titles: Record<string, string> = {
  likes: "What people like",
  dislikes: "What people dislike",
  requests: "What people ask for",
  ideas: "Related ideas and projects",
  developers: "Developers",
};

/** Items grouped by kind. Each item shows its text verbatim, its source links and any server note (e.g. "mock data"). */
export function ResearchGroups({ items }: { items: ResearchView["items"] }) {
  const groups = order
    .map((g) => ({ g, list: items.filter((i) => i.group === g) }))
    .filter((x) => x.list.length > 0);
  return (
    <div className="space-y-5">
      {groups.map(({ g, list }) => (
        <div key={g}>
          <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{titles[g]} ({list.length})</h4>
          <ul className="space-y-3">
            {list.map((it, i) => (
              <li key={`${g}-${i}`} className="rounded-lg border border-line bg-bg p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 text-ink">{it.text}</p>
                  {it.note && <Badge tone={/mock/i.test(it.note) ? "violet" : "amber"}>{it.note}</Badge>}
                </div>
                <div className="mt-2"><SourceList sources={it.sources} /></div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function formatWhen(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}
