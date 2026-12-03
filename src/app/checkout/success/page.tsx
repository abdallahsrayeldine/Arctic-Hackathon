"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../../web/api";
import { Button, Card, Loading, Notice, Page, PageHeader } from "../../../components/ui";
import { accessFlagFor, readPendingCheckout } from "../../../components/project/helpers";

const POLL_MS = 2000;
const MAX_POLLS = 30; // about 60 seconds

type Tier = "backer" | "beta" | "premium";
const TIER_LABEL: Record<Tier, string> = { backer: "Backer", beta: "Beta Pass", premium: "Premium" };
type Target = { kind: "tier"; projectId: string | null; tier: Tier; hadAccess: boolean; hasPending: boolean } | { kind: "pro" };
type State =
  | { s: "checking"; tries: number }
  | { s: "granted" }
  | { s: "timeout" }
  | { s: "error"; message: string };

function SuccessInner() {
  const sp = useSearchParams();
  const fixture = sp.get("fixture") === "1";
  const [target, setTarget] = useState<Target | null>(null);
  const [state, setState] = useState<State>({ s: "checking", tries: 0 });
  const [round, setRound] = useState(0);
  const cancelled = useRef(false);

  // Resolve which project/tier to check: query first, then what this tab remembered before redirecting.
  useEffect(() => {
    const pending = readPendingCheckout();
    const qp = sp.get("projectId") ?? sp.get("p");
    const qt = sp.get("tier");
    if (!qp && (sp.get("pro") === "1" || sp.get("kind") === "pro" || (pending?.kind === "pro"))) { setTarget({ kind: "pro" }); return; }
    const tp = pending?.kind === "tier" ? pending : null;
    const tier: Tier = qt === "beta" || qt === "premium" || qt === "backer" ? qt : tp?.tier ?? "backer";
    const projectId = qp ?? tp?.projectId ?? null;
    const match = !!tp && tp.projectId === projectId && tp.tier === tier;
    setTarget({ kind: "tier", projectId, tier, hadAccess: match && tp.hadAccess, hasPending: match });
  }, [sp]);

  const poll = useCallback(async (projectId: string, tier: Tier) => {
    cancelled.current = false;
    const flag = accessFlagFor(tier);
    for (let i = 1; i <= MAX_POLLS; i++) {
      if (cancelled.current) return;
      setState({ s: "checking", tries: i });
      const r = await api.project(projectId);
      if (cancelled.current) return;
      if (r.ok && !r.fixture && r.data.access[flag]) { setState({ s: "granted" }); return; }
      if (!r.ok && (r.error.code === "not_found" || r.error.code === "unauthorized")) { setState({ s: "error", message: r.error.message }); return; }
      await new Promise((res) => setTimeout(res, POLL_MS));
    }
    if (!cancelled.current) setState({ s: "timeout" });
  }, []);

  const pollPro = useCallback(async () => {
    cancelled.current = false;
    for (let i = 1; i <= MAX_POLLS; i++) {
      if (cancelled.current) return;
      setState({ s: "checking", tries: i });
      const r = await api.me();
      if (cancelled.current) return;
      if (r.ok && !r.fixture && r.data.developer.plan === "pro") { setState({ s: "granted" }); return; }
      if (!r.ok && r.error.code === "unauthorized") { setState({ s: "error", message: r.error.message }); return; }
      await new Promise((res) => setTimeout(res, POLL_MS));
    }
    if (!cancelled.current) setState({ s: "timeout" });
  }, []);

  useEffect(() => {
    if (!target || fixture) return;
    if (target.kind === "pro") { void pollPro(); return () => { cancelled.current = true; }; }
    if (!target.projectId) return;
    void poll(target.projectId, target.tier);
    return () => { cancelled.current = true; };
  }, [target, fixture, poll, pollPro, round]);

  const tierTarget = target?.kind === "tier" ? target : null;
  const pid = tierTarget?.projectId ?? null;
  const watching = !!target && (target.kind === "pro" || !!target.projectId);
  const projectHref = pid ? `/p/${encodeURIComponent(pid)}` : "/";

  return (
    <Page className="max-w-3xl">
      <PageHeader title="Checkout" subtitle="We confirm your payment with the server. The address alone never grants access." />
      {fixture && (
        <div className="space-y-4">
          <Notice tone="warn">Fixture checkout: no real payment happened, access is not granted.</Notice>
          <div className="flex gap-3"><Button href={projectHref}>Back to project</Button><Button variant="ghost" href="/">Home</Button></div>
        </div>
      )}
      {!fixture && !target && <Loading label="Reading your checkout" />}
      {!fixture && tierTarget && !tierTarget.projectId && (
        <Card>
          <p className="text-muted">We do not know which project this payment was for, so we cannot check your access from here. Open the project page and look at your access badges.</p>
          <div className="mt-4"><Button href="/">Home</Button></div>
        </Card>
      )}
      {!fixture && watching && state.s === "checking" && (
        <Card>
          <Loading label={`Checking (${state.tries}/${MAX_POLLS})`} />
          <p className="text-sm text-muted">
            {target?.kind === "pro"
              ? "Pro appears after the payment webhook reaches us. This usually takes a few seconds."
              : "Access appears after the payment webhook reaches us. This usually takes a few seconds."}
          </p>
        </Card>
      )}
      {!fixture && target?.kind === "pro" && state.s === "granted" && (
        <div className="space-y-4">
          <Notice tone="success">Pro is active. Your Pro limits and Premium sales are now available.</Notice>
          <div className="flex flex-wrap gap-3"><Button href="/developer">Open the developer dashboard</Button></div>
        </div>
      )}
      {!fixture && tierTarget?.projectId && state.s === "granted" && (
        <div className="space-y-4">
          <Notice tone="success">
            {tierTarget.hadAccess
              ? "You already had this access before paying, so this page cannot tell whether the new payment was processed. Check the developer's dashboard or your payment receipt."
              : tierTarget.hasPending
                ? `Access is active (payment processed): ${TIER_LABEL[tierTarget.tier]}.`
                : `Access is active: ${TIER_LABEL[tierTarget.tier]}.`}
          </Notice>
          <div className="flex flex-wrap gap-3">
            <Button href={projectHref}>Open the project</Button>
            {tierTarget.tier === "premium" && <Button variant="teal" href={projectHref}>Play the beta</Button>}
          </div>
        </div>
      )}
      {!fixture && watching && state.s === "timeout" && (
        <div className="space-y-4">
          <Notice tone="warn">
            {target?.kind === "pro"
              ? "Pro is not active yet. Webhooks can lag by a minute or two, or the payment may not have completed. Nothing has been granted."
              : "Not confirmed yet. Webhooks can lag by a minute or two, or the payment may not have completed. No access has been granted."}
          </Notice>
          <div className="flex gap-3">
            <Button onClick={() => setRound((n) => n + 1)}>Check again</Button>
            <Button variant="ghost" href={target?.kind === "pro" ? "/developer" : projectHref}>{target?.kind === "pro" ? "Developer dashboard" : "Back to project"}</Button>
          </div>
        </div>
      )}
      {!fixture && watching && state.s === "error" && (
        <div className="space-y-4">
          <Notice tone="error">{state.message}</Notice>
          <div className="flex gap-3">
            <Button onClick={() => setRound((n) => n + 1)}>Try again</Button>
            <Button variant="ghost" href="/">Home</Button>
          </div>
        </div>
      )}
    </Page>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense fallback={<Page><Loading /></Page>}>
      <SuccessInner />
    </Suspense>
  );
}
