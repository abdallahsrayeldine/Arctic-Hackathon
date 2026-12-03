"use client";
import { api } from "../../web/api";
import { useAction } from "../../web/hooks";
import { Badge, Button, Card, FixtureBadge, Notice } from "../ui";
import { radarVerdict, researchLabel, researchSource } from "../../web/research-label";
import { ResearchGroups, formatWhen } from "./ResearchGroups";

/** Idea Radar: novelty check for this community. Wording is limited to "similar found" / "no close match found". */
export function IdeaRadar({ communityId }: { communityId: string }) {
  const radar = useAction((id: string) => api.radar(id));
  const view = radar.data;
  const found = view ? view.items.length > 0 : false;
  // With no items there are no notes to inspect, so a fixture run counts as mock data.
  const mockRun = researchSource(view?.items) === "mock" || (!found && radar.fixture);
  return (
    <Card title="Idea Radar" action={<FixtureBadge show={radar.fixture} />}>
      <p className="mb-4 text-muted">
        Searches the web for projects similar to this community&apos;s ideas. A search can miss things,
        so treat the result as a hint, not proof.
      </p>
      <Button loading={radar.pending} onClick={() => radar.run(communityId)}>Run Idea Radar</Button>
      {radar.error && <div className="mt-4"><Notice tone="error">{radar.error}</Notice></div>}
      {view && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone={found ? "amber" : mockRun ? "violet" : "teal"}>{radarVerdict(view.items, mockRun)}</Badge>
            <span className="text-sm text-muted">
              {researchLabel(view.items)}: {view.cached ? "cached result" : "fresh result"} from {formatWhen(view.generatedAt)}
            </span>
          </div>
          {found ? <ResearchGroups items={view.items} /> : (
            <p className="text-muted">
              {mockRun ? "Mock data only, so this says nothing about the real web. " : "The search found no close match. "}
              That does not prove nobody has built it.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
