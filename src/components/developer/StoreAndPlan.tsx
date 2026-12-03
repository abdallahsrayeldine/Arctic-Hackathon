"use client";
import { useState } from "react";
import { api } from "../../web/api";
import { useAction } from "../../web/hooks";
import type { DashboardView } from "../../contracts/api";
import { LIMITS, PRICES } from "../../contracts/rules";
import { formatMoney, progressPercent, splitStatusLabel } from "../../web/format";
import { Badge, Button, Card, FixtureBadge, Notice, ProgressBar } from "../ui";
import { INVALID_PAYMENT_LINK, rememberPendingPro } from "../project/helpers";
import { safeCheckoutTarget, safeHttpUrl } from "../../web/safe-url";

export function StoreCard({ dev, fixture }: { dev: DashboardView["developer"]; fixture: boolean }) {
  return (
    <Card title="Store" action={<FixtureBadge show={fixture} />}>
      {dev.hasStore ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-muted">Commission</span>
            <Badge tone="amber">{dev.commissionPercent ?? "?"}%</Badge>
            <span className="text-muted">Split</span>
            <Badge tone={dev.splitStatus === "split" ? "teal" : dev.splitStatus === "calculated" ? "amber" : "neutral"}>
              {splitStatusLabel(dev.splitStatus)}
            </Badge>
          </div>
          {safeHttpUrl(dev.claimUrl) ? (
            <p className="text-sm">
              <a href={safeHttpUrl(dev.claimUrl)!} target="_blank" rel="noopener noreferrer" className="break-all text-teal underline-offset-2 hover:underline">
                Claim your store
              </a>
              {dev.claimToken ? <span className="text-muted"> (claim token held on the server)</span> : null}
            </p>
          ) : (
            <p className="text-sm text-muted">No claim link available.</p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-muted">You have no store yet. Creating one is free and needed before you can sell tiers.</p>
          <Button href="/developer/onboard">Set up store</Button>
        </div>
      )}
    </Card>
  );
}

export function PlanCard({ dev, fixture }: { dev: DashboardView["developer"]; fixture: boolean }) {
  const [note, setNote] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const checkout = useAction(() => api.proCheckout());
  const limits = LIMITS[dev.plan];
  const isPro = dev.plan === "pro";

  async function upgrade() {
    setNote(null);
    setLinkError(null);
    const r = await checkout.run();
    if (!r.ok) return;
    if (r.fixture) {
      setNote("Fixture mode: no real checkout was opened.");
      return;
    }
    const target = safeCheckoutTarget(r.data.checkoutUrl);
    if (!target) { setLinkError(INVALID_PAYMENT_LINK); return; }
    rememberPendingPro();
    setNote("Opening CREEM checkout...");
    window.location.assign(target);
  }

  return (
    <Card title="Plan" action={<FixtureBadge show={fixture || checkout.fixture} />}>
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <Badge tone={isPro ? "teal" : "neutral"}>{isPro ? "Pro" : "Free"}</Badge>
          {isPro && <span className="text-sm text-muted">{formatMoney(PRICES.proMonthly)}/month</span>}
        </div>
        <ul className="space-y-1 text-sm text-muted">
          <li>Projects: {limits.projects >= 1000 ? "unlimited" : limits.projects}</li>
          <li>Research runs / month: {limits.research}</li>
          <li>Agent tests / month: {limits.agentTest}</li>
          <li>Sandbox minutes / month: {limits.sandboxMinutes}</li>
          <li>Mention monitoring: {limits.monitoring ? "yes" : "no"}</li>
          <li>Can sell Premium: {limits.sellPremium ? "yes" : "no"}</li>
        </ul>
        <p className="mb-2 text-sm text-muted">Pro is a subscription for beta and early-access builds and sandbox testing: more projects, higher research and agent-test limits, and the right to sell Premium.</p>
        {!isPro && (
          <Button variant="teal" loading={checkout.pending} onClick={upgrade}>
            Upgrade to Pro {formatMoney(PRICES.proMonthly)}/month
          </Button>
        )}
        {checkout.error && <Notice tone="error">{checkout.error}</Notice>}
        {linkError && <Notice tone="error">{linkError}</Notice>}
        {note && <Notice tone="info">{note}</Notice>}
      </div>
    </Card>
  );
}

export function UsageCard({ usage }: { usage: DashboardView["usage"] }) {
  const rows: { label: string; v: [number, number] }[] = [
    { label: "Research runs", v: usage.research },
    { label: "Agent tests", v: usage.agentTest },
    { label: "Sandbox minutes", v: usage.sandboxMinutes },
  ];
  return (
    <Card title="Usage this month">
      <div className="space-y-4">
        {rows.map((r) => (
          <ProgressBar key={r.label} percent={progressPercent(r.v[0], r.v[1])} tone={r.v[0] >= r.v[1] ? "amber" : "teal"}
            label={`${r.label}: ${r.v[0]} / ${r.v[1]}`} />
        ))}
      </div>
    </Card>
  );
}
