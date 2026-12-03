// Small pure helpers for the project / play / checkout pages.
import type { ProjectView } from "../../contracts/api";
import { PRICES } from "../../contracts/rules";
import { formatMoney, parseEurosToCents } from "../../web/format";
import { safeCheckoutTarget, safeHttpUrl } from "../../web/safe-url";

export { safeHttpUrl, safeCheckoutTarget };

/** Origin of the separate demo server. The literal env access lets Next inline it at build time. */
export function demoOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_DEMO_ORIGIN || "http://localhost:4001";
  return raw.replace(/\/+$/, "");
}

/** The only slug scripts/demo-server.mjs serves by default. */
export const DEMO_SLUG = "snake2048";

/** The local Snake x 2048 demo build (what the mock sandbox embeds). */
export function localDemoUrl(): string {
  return `${demoOrigin()}/${DEMO_SLUG}/`;
}

/** Free-demo URL. The demo server serves only allow-listed slugs, never release ids, so a project with a demo release shows the local checked build; no demo release, no frame. */
export function demoUrl(demoReleaseId: string | null | undefined): string | null {
  if (!demoReleaseId) return null;
  return localDemoUrl();
}

type Reward = ProjectView["rewards"][number];

/** Best reward the amount unlocks: highest minimum <= amount that is still available. */
export function unlockedReward(rewards: Reward[], amountCents: number | null): Reward | null {
  if (amountCents === null) return null;
  const ok = rewards.filter((r) => r.minAmountCents <= amountCents && r.remaining !== 0);
  if (!ok.length) return null;
  return ok.reduce((a, b) => (b.minAmountCents > a.minAmountCents ? b : a));
}

/** Cheapest still-available reward above the amount, to nudge the supporter. */
export function nextReward(rewards: Reward[], amountCents: number | null): Reward | null {
  const above = rewards.filter((r) => (amountCents === null || r.minAmountCents > amountCents) && r.remaining !== 0);
  if (!above.length) return null;
  return above.reduce((a, b) => (b.minAmountCents < a.minAmountCents ? b : a));
}

export type TierName = "backer" | "beta" | "premium";
export type PendingCheckout =
  | { kind: "tier"; projectId: string; tier: TierName; hadAccess: boolean; at: number }
  | { kind: "pro"; at: number };
const PENDING_KEY = "mergeyard.pendingCheckout";

/** Remember what we are paying for, so /checkout/success can poll the right flag. Never grants anything. */
export function rememberPendingCheckout(p: { projectId: string; tier: TierName; hadAccess: boolean }): void {
  save({ kind: "tier", ...p, at: Date.now() });
}
/** Remember a Pro upgrade in flight. */
export function rememberPendingPro(): void {
  save({ kind: "pro", at: Date.now() });
}
function save(rec: PendingCheckout): void {
  try { sessionStorage.setItem(PENDING_KEY, JSON.stringify(rec)); } catch { /* storage unavailable */ }
}

/** Parse a stored pending record. Pure, so it can be tested. Old records without "kind" are tier records. */
export function parsePendingCheckout(raw: string | null): PendingCheckout | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { kind?: unknown; projectId?: unknown; tier?: unknown; hadAccess?: unknown; at?: unknown };
    const at = typeof v.at === "number" ? v.at : 0;
    if (v.kind === "pro") return { kind: "pro", at };
    if (typeof v.projectId !== "string") return null;
    const tier: TierName = v.tier === "beta" || v.tier === "premium" ? v.tier : "backer";
    return { kind: "tier", projectId: v.projectId, tier, hadAccess: !!v.hadAccess, at };
  } catch {
    return null;
  }
}
export function readPendingCheckout(): PendingCheckout | null {
  try { return parsePendingCheckout(sessionStorage.getItem(PENDING_KEY)); } catch { return null; }
}

/** Validate a checkout URL from the server. Absolute http(s) or same-site path only (no "//", no backslash). */
export function resolveCheckoutUrl(url: string, projectId: string, tier: string): string | null {
  const ok = safeCheckoutTarget(url);
  if (!ok) return null;
  if (ok.startsWith("/") && ok.startsWith("/checkout/success")) {
    // Our own success page: tell it which project and tier to check.
    const u = new URL(ok, "http://local.invalid");
    if (!u.searchParams.has("p")) u.searchParams.set("p", projectId);
    if (!u.searchParams.has("tier")) u.searchParams.set("tier", tier);
    return `${u.pathname}${u.search}`;
  }
  return ok;
}

export function accessFlagFor(tier: TierName): keyof ProjectView["access"] {
  return tier === "premium" ? "sandbox" : tier === "beta" ? "beta" : "backer";
}

/** Error codes that mean "wrong or missing persona". Polling will never succeed, so the success page stops. */
const PERSONA_ERROR_CODES = new Set(["unauthenticated", "unauthorized", "forbidden", "not_developer", "401", "403"]);
export function isPersonaError(code: string | null | undefined): boolean {
  return !!code && PERSONA_ERROR_CODES.has(code.toLowerCase());
}
export const PERSONA_HINT = "Pick the matching persona (Dev for Pro, the buyer for a project) and reload.";

/** Backer pay-what-you-want field: the suggested amount as the prefilled text. */
export function suggestedBackerText(): string {
  return (PRICES.backerSuggested / 100).toFixed(2);
}

export type BackerAmount =
  | { status: "ok"; cents: number }
  | { status: "below_min"; cents: number; message: string }
  | { status: "invalid"; message: string };

/** Parse the euro text the supporter typed. Never throws; only "ok" may be sent to the server. */
export function parseBackerAmount(input: string): BackerAmount {
  const cents = parseEurosToCents(input);
  if (cents === null) return { status: "invalid", message: `Enter an amount in euros, for example ${suggestedBackerText()}.` };
  if (cents < PRICES.backerMin) return { status: "below_min", cents, message: `The minimum is ${formatMoney(PRICES.backerMin)}.` };
  return { status: "ok", cents };
}

export const INVALID_PAYMENT_LINK = "The payment link was not a valid web address.";

/** Sandbox attribute for the play iframe: same-origin or non-hosted frames get scripts only. */
export function playSandbox(kind: "hosted" | "desktop" | "mock", url: string, pageOrigin: string | null): string {
  if (kind !== "hosted") return "allow-scripts";
  let sameOrigin = false;
  try { sameOrigin = pageOrigin !== null && new URL(url).origin === pageOrigin; } catch { /* treat as cross-origin */ }
  return sameOrigin ? "allow-scripts" : "allow-scripts allow-same-origin allow-forms allow-popups";
}

function versionParts(v: string): number[] {
  return v.replace(/^v/i, "").split(/[.\-+]/).map((p) => (/^\d+$/.test(p) ? Number(p) : 0));
}
function compareVersions(a: string, b: string): number {
  const x = versionParts(a), y = versionParts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Newest published beta: highest version; on a tie the later list entry. ProjectView.releases lists only PUBLISHED releases (no `published` flag), so a missing flag counts as published. */
export function newestPublishedBeta<R extends { version: string; stage: string; published?: boolean }>(releases: R[]): R | null {
  let best: R | null = null;
  for (const r of releases) {
    if (r.stage !== "beta" || r.published === false) continue;
    if (!best || compareVersions(r.version, best.version) >= 0) best = r;
  }
  return best;
}
