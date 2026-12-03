"use client";
import { useState, type FormEvent } from "react";
import { api, type StoreResult } from "../../../web/api";
import { useAction } from "../../../web/hooks";
import { COMMISSION, PRICES } from "../../../contracts/rules";
import { formatMoney, splitExample, splitStatusLabel } from "../../../web/format";
import { safeHttpUrl } from "../../../web/safe-url";
import { Badge, Button, Card, FixtureBadge, Notice, Page, PageHeader } from "../../../components/ui";

function Example({ label, cents, percent }: { label: string; cents: number; percent: number }) {
  const s = splitExample(cents, percent);
  return (
    <li className="rounded-lg border border-line bg-surface-2 px-4 py-3">
      <span className="text-muted">{label}: </span>
      a {formatMoney(cents)} payment, you keep <strong className="text-teal">{formatMoney(s.developerCents)}</strong>,
      Mergeyard gets <strong className="text-amber">{formatMoney(s.commissionCents)}</strong> ({percent}%).
    </li>
  );
}

function StoreResultCard({ result, fixture }: { result: StoreResult; fixture: boolean }) {
  const claimHref = safeHttpUrl(result.claimUrl);
  return (
    <Card title="Your store is ready" action={<FixtureBadge show={fixture} />}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-muted">Revenue split:</span>
          <Badge tone={result.splitStatus === "split" ? "teal" : result.splitStatus === "calculated" ? "amber" : "neutral"}>
            {splitStatusLabel(result.splitStatus)}
          </Badge>
        </div>
        {result.splitStatus === "calculated" && (
          <Notice tone="warn">
            The split could not be created in test mode. Mergeyard&apos;s share is recorded and shown as
            &quot;calculated, not yet split&quot;.
          </Notice>
        )}
        <div className="space-y-1">
          <div className="text-sm text-muted">Claim link</div>
          {claimHref ? (
            <a href={claimHref} target="_blank" rel="noopener noreferrer" className="break-all text-teal underline-offset-2 hover:underline">
              {claimHref}
            </a>
          ) : (
            <p className="text-muted">No claim link returned yet.</p>
          )}
          <p className="text-sm text-muted">
            {result.claimToken
              ? "A claim token was issued and is stored on the server. It is not shown here."
              : "No claim token was issued."}
          </p>
        </div>
        <Button href="/developer">Go to developer dashboard</Button>
      </div>
    </Card>
  );
}

export default function OnboardPage() {
  const [percent, setPercent] = useState<number>(COMMISSION.default);
  const [consent, setConsent] = useState(false);
  const create = useAction((b: { commissionPercent: number; consent: true }) => api.createStore(b));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!consent) return;
    await create.run({ commissionPercent: percent, consent: true });
  }

  return (
    <Page>
      <PageHeader
        title="Set up your store"
        subtitle="Free to start. Pick the share Mergeyard takes from each sale in your own CREEM store."
        back={{ href: "/developer", label: "Developer dashboard" }}
      />
      {create.data ? (
        <StoreResultCard result={create.data} fixture={create.fixture} />
      ) : (
        <form onSubmit={submit} className="grid gap-6 lg:grid-cols-2">
          <Card title="Commission">
            <div className="space-y-4">
              <label className="block">
                <span className="mb-2 flex items-baseline justify-between">
                  <span className="text-sm font-semibold">Mergeyard share of every sale</span>
                  <span className="font-display text-3xl text-amber">{percent}%</span>
                </span>
                <input
                  type="range" min={COMMISSION.min} max={COMMISSION.max} step={1} value={percent}
                  onChange={(e) => setPercent(Number(e.target.value))}
                  className="w-full accent-amber" aria-label="Commission percent"
                />
                <span className="mt-1 flex justify-between text-xs text-muted">
                  <span>{COMMISSION.min}%</span><span>{COMMISSION.max}%</span>
                </span>
              </label>
              <p className="text-sm text-muted">
                It applies to every sale in your store (supporter tiers), through a CREEM revenue split.
                Mergeyard also earns from Pro ({formatMoney(PRICES.proMonthly)}/month).
              </p>
              <ul className="space-y-2 text-sm">
                <Example label="Backer" cents={PRICES.backerSuggested} percent={percent} />
                <Example label="Premium subscription" cents={PRICES.premium} percent={percent} />
              </ul>
            </div>
          </Card>

          <Card title="Consent and create">
            <div className="space-y-4">
              <label className="flex items-start gap-3 rounded-lg border border-line bg-surface-2 p-4">
                <input
                  type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)}
                  className="mt-1 h-5 w-5 accent-amber" required
                />
                <span>I agree Mergeyard takes this share ({percent}%) of every sale in my store via a revenue split.</span>
              </label>
              {create.error && <Notice tone="error">{create.error}</Notice>}
              <Button type="submit" loading={create.pending} disabled={!consent}>
                Create my store
              </Button>
              {!consent && <p className="text-sm text-muted">Tick the box to continue.</p>}
            </div>
          </Card>
        </form>
      )}
    </Page>
  );
}
