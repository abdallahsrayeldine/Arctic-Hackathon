"use client";
import { api } from "../../web/api";
import { useAction, useApi } from "../../web/hooks";
import type { ResearchView } from "../../contracts/api";
import { Badge, Button, Card, Empty, Loading, Notice } from "../ui";
import { hasResearchResults, researchLabel, researchSource } from "../../web/research-label";
import { ResearchGroups, formatWhen } from "./ResearchGroups";
import { ResearchProgress } from "./ResearchProgress";

/** Community Pulse: sourced likes, dislikes and requests from Keenable web research. */
export function PulsePanel({ ideaId }: { ideaId: string }) {
  const pulse = useApi(() => api.pulse(ideaId), [ideaId]);
  const refresh = useAction((id: string) => api.refreshPulse(id));
  const me = useApi(() => api.currentUser(), []);
  const isDeveloper = me.data?.role === "developer";
  const view: ResearchView | null = refresh.data ?? pulse.data;
  const limitHit = !!refresh.error && /limit|quota|upgrade|pro/i.test(refresh.error);
  return (
    <Card title="Community Pulse">
      <p className="mb-1 text-muted">
        {researchLabel(view?.items)}. Every item links to its source.
      </p>
      {view && (
        <p className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted">
          {hasResearchResults(view.items) ? (
            <>
              <span>Generated {formatWhen(view.generatedAt)}</span>
              <Badge tone={view.cached ? "neutral" : "teal"}>{view.cached ? "cached" : "fresh"}</Badge>
            </>
          ) : (
            <span>No run yet.</span>
          )}
          {researchSource(view.items) === "mock" && <Badge tone="violet">mock</Badge>}
        </p>
      )}
      <div className="mb-4 flex items-center gap-3">
        {isDeveloper ? (
          <>
            <Button variant="ghost" loading={refresh.pending} onClick={() => refresh.run(ideaId)}>Refresh research</Button>
            <span className="text-sm text-muted">Each fresh run uses one research run from the developer plan.</span>
          </>
        ) : (
          !me.loading && <span className="text-sm text-muted">Developers run research; you see the latest result.</span>
        )}
      </div>
      {refresh.pending && <div className="mb-4"><ResearchProgress pending what="Community Pulse" /></div>}
      {refresh.error && (
        <div className="mb-4">
          <Notice tone={limitHit ? "warn" : "error"}>
            {refresh.error}{limitHit && " Pro raises the monthly research limit."}
          </Notice>
        </div>
      )}
      {pulse.loading && !view && <Loading label="Loading pulse" />}
      {pulse.error && !view && (
        <Notice tone="warn">
          Could not load the pulse: {pulse.error}.
        </Notice>
      )}
      {!pulse.loading && !pulse.error && view && view.items.length === 0 && (
        <Empty title="No run yet" hint={isDeveloper ? "No research has run for this idea. Try Refresh research." : "No research has run for this idea yet."} />
      )}
      {view && view.items.length > 0 && <ResearchGroups items={view.items} />}
    </Card>
  );
}
