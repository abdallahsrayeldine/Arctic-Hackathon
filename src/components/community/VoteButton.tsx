"use client";
import { api } from "../../web/api";
import { useAction } from "../../web/hooks";
import type { IdeaView } from "../../contracts/api";
import { Button, FixtureBadge, ProgressBar } from "../ui";

/** Vote toggle with progress toward the idea's vote target. Reports the server's IdeaView upward. */
export function VoteButton({ idea, onChange, compact }: { idea: IdeaView; onChange: (i: IdeaView) => void; compact?: boolean }) {
  const vote = useAction((id: string) => api.vote(id));
  async function click() {
    const r = await vote.run(idea.id);
    if (r.ok) onChange(r.data);
  }
  const pct = idea.voteTarget > 0 ? (idea.votes / idea.voteTarget) * 100 : 0;
  return (
    <div className={compact ? "w-48 shrink-0" : "w-full max-w-sm"}>
      <div className="mb-2 flex items-center gap-2">
        <Button variant={idea.voted ? "teal" : "primary"} loading={vote.pending} onClick={click}
          aria-pressed={idea.voted} className={compact ? "px-3 py-1.5 text-sm" : undefined}>
          {idea.voted ? "Voted (undo)" : "Vote"}
        </Button>
        <FixtureBadge show={vote.fixture} />
      </div>
      <ProgressBar percent={pct} tone="teal" label={`${idea.votes} / ${idea.voteTarget} votes`} />
      {vote.error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {vote.error} Use the persona switcher to pick a member.
        </p>
      )}
    </div>
  );
}
