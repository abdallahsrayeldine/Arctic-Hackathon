"use client";
import { useState, type FormEvent } from "react";
import type { ProjectView } from "../../contracts/api";
import { PRICES } from "../../contracts/rules";
import { api } from "../../web/api";
import { formatMoney, parseEurosToCents, progressPercent } from "../../web/format";
import { useAction } from "../../web/hooks";
import { Badge, Button, Card, Field, FixtureBadge, Input, Money, Notice, ProgressBar } from "../ui";
import { INVALID_PAYMENT_LINK, nextReward, rememberPendingCheckout, resolveCheckoutUrl, unlockedReward } from "./helpers";

export function GoalCard({ goal }: { goal: ProjectView["goal"] }) {
  if (!goal) {
    return (
      <Card title="Funding goal">
        <p className="text-muted">The developer has not set a funding goal yet.</p>
      </Card>
    );
  }
  const pct = progressPercent(goal.raisedCents, goal.amountCents);
  return (
    <Card title="Funding goal">
      <p className="mb-3 text-lg text-ink">{goal.title}</p>
      <ProgressBar percent={pct} tone="teal" />
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span><Money cents={goal.raisedCents} strong /> <span className="text-muted">raised of</span> <Money cents={goal.amountCents} /></span>
        <span className="text-muted">{Math.round(pct)}% funded</span>
      </div>
      <p className="mt-2 text-xs text-muted">Every payment buys a tier. There is no all-or-nothing and no escrow: the goal is a progress marker.</p>
    </Card>
  );
}

export function RewardsCard({ rewards }: { rewards: ProjectView["rewards"] }) {
  return (
    <Card title="Rewards">
      {rewards.length === 0 ? (
        <p className="text-muted">No rewards yet.</p>
      ) : (
        <ul className="space-y-2">
          {[...rewards].sort((a, b) => a.minAmountCents - b.minAmountCents).map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
              <span><Money cents={r.minAmountCents} strong /> <span className="text-muted">and up</span>: {r.description}</span>
              {r.remaining === null ? <Badge>unlimited</Badge> : r.remaining === 0 ? <Badge tone="red">sold out</Badge> : <Badge tone="amber">{r.remaining} left</Badge>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

type Tier = "backer" | "beta" | "premium";

function useCheckout(project: ProjectView) {
  const action = useAction((b: { projectId: string; tier: Tier; amountCents?: number }) => api.checkout(b));
  const [redirecting, setRedirecting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  async function go(tier: Tier, amountCents?: number) {
    setLocalError(null);
    const hadAccess = tier === "premium" ? project.access.sandbox : tier === "beta" ? project.access.beta : project.access.backer;
    const r = await action.run({ projectId: project.id, tier, ...(amountCents !== undefined ? { amountCents } : {}) });
    if (!r.ok) return;
    const target = resolveCheckoutUrl(r.data.checkoutUrl, project.id, tier);
    if (!target) { setLocalError(INVALID_PAYMENT_LINK); return; }
    rememberPendingCheckout({ projectId: project.id, tier, hadAccess });
    setRedirecting(true);
    window.location.assign(target);
  }
  return { go, pending: action.pending || redirecting, error: action.error ?? localError, fixture: action.fixture };
}

export function BackerCard({ project }: { project: ProjectView }) {
  const [text, setText] = useState(formatMoney(PRICES.backerSuggested).replace("€", ""));
  const checkout = useCheckout(project);
  const cents = parseEurosToCents(text);
  const tooLow = cents !== null && cents < PRICES.backerMin;
  const valid = cents !== null && !tooLow;
  const opened = project.tiers.some((t) => t.kind === "backer");
  const unlocked = valid ? unlockedReward(project.rewards, cents) : null;
  const upsell = valid ? nextReward(project.rewards, cents) : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (valid && cents !== null) void checkout.go("backer", cents);
  }

  return (
    <Card title="Backer: pay what you want" action={project.access.backer ? <Badge tone="teal">You are a backer</Badge> : undefined}>
      <p className="mb-3 text-muted">
        One-time payment. Gives a badge, backer devlogs, roadmap vote, rewards and every stable release.
        Minimum <Money cents={PRICES.backerMin} />, suggested <Money cents={PRICES.backerSuggested} />.
      </p>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Your amount in euros" hint={tooLow ? undefined : "Pick any amount from the minimum up."}>
          <div className="flex items-center gap-2">
            <span className="font-display text-lg text-teal" aria-hidden>€</span>
            <Input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} aria-invalid={!valid} className="max-w-40" />
          </div>
        </Field>
        {cents === null && <Notice tone="warn">Enter an amount like 10 or 12.50.</Notice>}
        {tooLow && <Notice tone="warn">The minimum is {formatMoney(PRICES.backerMin)}.</Notice>}
        {valid && (
          <div className="text-sm">
            {unlocked ? (
              <p className="text-teal">This amount qualifies for the reward, if the payment goes through: {unlocked.description}</p>
            ) : (
              <p className="text-muted">No reward qualifies at this amount.</p>
            )}
            {upsell && <p className="text-muted">Next reward at {formatMoney(upsell.minAmountCents)}: {upsell.description}</p>}
          </div>
        )}
        {!opened && <Notice tone="warn">The developer has not opened the Backer tier yet; checkout may be refused.</Notice>}
        {checkout.error && <Notice tone="error">{checkout.error}</Notice>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={checkout.pending} disabled={!valid}>Back this project</Button>
          <FixtureBadge show={checkout.fixture} />
          {valid && cents !== null && <span className="text-sm text-muted">Your chosen amount: <Money cents={cents} strong /> (sent with the checkout request; the payment page shows the final price)</span>}
        </div>
      </form>
    </Card>
  );
}

const TIER_INFO: Record<"beta" | "premium", { title: string; price: number; gives: string; locked: string }> = {
  beta: { title: "Beta Pass", price: PRICES.beta, gives: "Backer perks plus beta releases to run yourself. No sandbox.", locked: "Opens with the first release." },
  premium: { title: "Premium", price: PRICES.premium, gives: "Beta Pass plus play and test beta builds in our sandbox.", locked: "Opens with the first release, and needs the developer on Pro." },
};

export function TierCard({ project, kind }: { project: ProjectView; kind: "beta" | "premium" }) {
  const info = TIER_INFO[kind];
  const tier = project.tiers.find((t) => t.kind === kind);
  const checkout = useCheckout(project);
  const have = kind === "premium" ? project.access.sandbox : project.access.beta;
  if (!tier) {
    return (
      <Card title={info.title}>
        <div className="mb-2 flex items-center gap-2"><Badge>locked</Badge><span className="text-muted"><Money cents={info.price} /> / month</span></div>
        <p className="text-muted">{info.gives}</p>
        <p className="mt-2 text-sm text-amber">{info.locked}</p>
      </Card>
    );
  }
  return (
    <Card title={info.title} action={have ? <Badge tone="teal">You have access</Badge> : undefined}>
      <div className="mb-2"><Money cents={tier.priceCents} strong /> <span className="text-muted">/ month</span></div>
      <p className="text-muted">{info.gives}</p>
      {checkout.error && <div className="mt-3"><Notice tone="error">{checkout.error}</Notice></div>}
      <div className="mt-4 flex items-center gap-3">
        <Button variant={kind === "premium" ? "primary" : "teal"} loading={checkout.pending} disabled={have} onClick={() => void checkout.go(kind)}>
          {have ? "Subscribed" : `Get ${info.title}`}
        </Button>
        <FixtureBadge show={checkout.fixture} />
      </div>
    </Card>
  );
}
