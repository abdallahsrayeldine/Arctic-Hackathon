"use client";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { PlayView } from "../../../contracts/api";
import { PRICES } from "../../../contracts/rules";
import { api } from "../../../web/api";
import { Badge, Button, Card, FixtureBadge, Loading, Notice, Page, PageHeader, Money } from "../../../components/ui";
import { localDemoUrl, playSandbox, safeHttpUrl } from "../../../components/project/helpers";

type Failure = { code: string; message: string };
type State =
  | { s: "starting" }
  | { s: "ready"; view: PlayView; fixture: boolean }
  | { s: "failed"; err: Failure };

function useCountdown(expiresAt: string | null): { label: string | null; expired: boolean } {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [expiresAt]);
  if (!expiresAt) return { label: null, expired: false };
  const end = new Date(expiresAt).getTime();
  if (Number.isNaN(end)) return { label: null, expired: false };
  const left = Math.max(0, Math.round((end - now) / 1000));
  const m = Math.floor(left / 60), s = String(left % 60).padStart(2, "0");
  return { label: `${m}:${s}`, expired: left === 0 };
}

function Refusal({ err, projectId }: { err: Failure; projectId: string | null }) {
  const back = projectId ? `/p/${encodeURIComponent(projectId)}` : "/";
  let title = "The sandbox could not start";
  let body: React.ReactNode = err.message;
  switch (err.code) {
    case "forbidden":
      title = "Premium is required";
      body = <>Playing beta builds in the sandbox is part of the Premium tier (<Money cents={PRICES.premium} /> / month, sold in the developer&apos;s own store). Backer and Beta Pass tiers cannot start a sandbox.</>;
      break;
    case "unauthorized":
      title = "Pick a persona first";
      body = "You are not signed in. Use the persona switcher in the top bar (for example the supporter), then try again.";
      break;
    case "not_found":
      title = "Release not found";
      body = "That release id does not exist. Check the id with the developer.";
      break;
    case "not_checked":
      title = "Release not checked yet";
      body = "This release has not passed its check, so it cannot be played. " + err.message;
      break;
    case "quota_exceeded":
      title = "Sandbox minutes used up";
      body = "The developer's sandbox minutes for this month are used up. Try again next month or ask the developer to go Pro.";
      break;
    case "sandbox_unavailable":
      title = "Sandbox unavailable";
      body = "The sandbox provider could not start a box right now. You were not charged any minutes. Try again.";
      break;
  }
  const premiumRelated = err.code === "forbidden";
  return (
    <Card className="border-danger/40">
      <div className="mb-2 flex items-center gap-2"><Badge tone="red">refused</Badge><span className="text-xs text-muted">code: {err.code}</span></div>
      <h2 className="font-pixel text-xl text-ink">{title}</h2>
      <p className="mt-2 text-muted">{body}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        {premiumRelated && <Button href={back}>Upgrade to Premium</Button>}
        <Button variant="ghost" href={back}>{projectId ? "Back to project" : "Back to home"}</Button>
        {projectId && <Button variant="ghost" href="/">Home</Button>}
      </div>
    </Card>
  );
}

function Player({ view, fixture, onRestart }: { view: PlayView; fixture: boolean; onRestart: () => void }) {
  const { label, expired } = useCountdown(view.expiresAt);
  const isMock = view.kind === "mock";
  // Mock sandbox: the demo server only serves its allow-listed slug, so embed that and ignore the release URL.
  const url = isMock ? safeHttpUrl(localDemoUrl()) : safeHttpUrl(view.url);
  const pageOrigin = typeof window === "undefined" ? null : window.location.origin;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {isMock ? <Badge tone="violet">mock sandbox</Badge> : <Badge tone="teal">{view.kind === "hosted" ? "hosted sandbox" : "desktop sandbox"}</Badge>}
        <FixtureBadge show={fixture} />
        {label && !expired && <Badge tone="amber">session ends in {label}</Badge>}
        {expired && <Badge tone="red">session ended</Badge>}
        {!view.expiresAt && <Badge>no expiry reported</Badge>}
      </div>
      {isMock && (
        <Notice tone="warn">
          Mock sandbox: showing the local Snake x 2048 demo build, not a boat sandbox. No isolated box was created.
        </Notice>
      )}
      {expired ? (
        <Card><p className="mb-3 text-muted">This session has ended.</p><Button onClick={onRestart}>Start a new session</Button></Card>
      ) : view.kind === "desktop" ? (
        <Card title="Desktop build">
          <p className="mb-3 text-muted">This build runs as a desktop session. Open it with the link below.</p>
          {url ? <Button href={url} target="_blank" rel="noopener noreferrer">Open desktop session</Button> : <Notice tone="error">The server returned an invalid session address.</Notice>}
        </Card>
      ) : url ? (
        <Card>
          <iframe
            title="Sandbox"
            src={url}
            // A cross-origin hosted Boat page needs same-origin for its own cookies; same-origin pages, the mock and the local demo get scripts only.
            sandbox={playSandbox(view.kind, url, pageOrigin)}
            className="h-[28rem] w-full rounded-lg border border-line bg-black"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <a href={url} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-line px-3 py-1.5 font-semibold text-teal hover:bg-surface-2">Open in new tab</a>
            {view.kind === "hosted" && <span className="text-muted">UNVERIFIED: embedding a hosted Boat page may be blocked by the browser (partitioned cookie). If the frame stays blank, use Open in new tab.</span>}
          </div>
        </Card>
      ) : (
        <Notice tone="info">No playable web address was returned{isMock ? " (mock sandbox)" : ""}.</Notice>
      )}
    </div>
  );
}

function PlayInner() {
  const params = useParams<{ releaseId: string }>();
  const releaseId = Array.isArray(params.releaseId) ? params.releaseId[0]! : params.releaseId;
  const projectId = useSearchParams().get("p");
  const [state, setState] = useState<State>({ s: "starting" });
  const started = useRef<string | null>(null);

  const start = useCallback(async () => {
    setState({ s: "starting" });
    try {
      const r = await api.play(releaseId);
      if (r.ok) setState({ s: "ready", view: r.data, fixture: !!r.fixture });
      else setState({ s: "failed", err: { code: r.error.code, message: r.error.message } });
    } catch (e) {
      setState({ s: "failed", err: { code: "network", message: e instanceof Error ? e.message : "Request failed" } });
    }
  }, [releaseId]);

  useEffect(() => {
    if (started.current === releaseId) return; // guard against double effects in dev
    started.current = releaseId;
    void start();
  }, [releaseId, start]);

  return (
    <Page>
      <PageHeader
        title="Sandbox play"
        subtitle={`Release ${releaseId}`}
        back={{ href: projectId ? `/p/${encodeURIComponent(projectId)}` : "/", label: projectId ? "Back to project" : "Home" }}
      />
      {state.s === "starting" && <Loading label="Starting your sandbox (this can take a little while)" />}
      {state.s === "failed" && (
        <div className="space-y-3">
          <Refusal err={state.err} projectId={projectId} />
          {(state.err.code === "sandbox_unavailable" || state.err.code === "network" || state.err.code === "bad_response") && (
            <Button variant="ghost" onClick={() => void start()}>Try again</Button>
          )}
        </div>
      )}
      {state.s === "ready" && <Player view={state.view} fixture={state.fixture} onRestart={() => void start()} />}
    </Page>
  );
}

export default function PlayPage() {
  return (
    <Suspense fallback={<Page><Loading /></Page>}>
      <PlayInner />
    </Suspense>
  );
}
