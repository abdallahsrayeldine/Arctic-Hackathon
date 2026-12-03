// Owner: Agent 3. CREEM webhook processing for the developers' stores and our platform store.
// Payload paths follow docs.creem.io and are UNVERIFIED against a live capture.
// Idempotency is claim-first: a redelivered old event must never re-apply after a refund.
// If processing throws, the claim is released and the error rethrown (route answers 5xx, CREEM retries).
import type { CommerceService } from "../contracts/commerce";
import type { CoreService } from "../contracts/core";
import { COMMISSION } from "../contracts/rules";
import type { Developer, TierKind } from "../contracts/types";
import { decrypt } from "../core/crypto";
import { fail, ok } from "../core/http";
import { isProActive } from "./service";
import { verifyAgainstAny } from "./signature";

export interface CreemEvent { id: string; eventType: string; created_at?: number | string; object?: any }
export type WebhookResult =
  | { status: "processed" }
  | { status: "duplicate" }
  | { status: "ignored"; reason: string };

export interface WebhookDeps {
  core: CoreService;
  commerce?: CommerceService;
  now?: () => Date;
  /** Secret overrides, mainly for tests. Defaults to process.env. */
  env?: Record<string, string | undefined>;
  /** Decrypt stored webhook secrets. Defaults to src/core/crypto decrypt. */
  decryptSecret?: (blob: string) => string;
}

const SPLIT_FEE_FACTOR = 0.98; // CREEM split fee is about 2%; this is an estimate, not the booked amount.
const FALLBACK_PERIOD_MS = 31 * 24 * 3600 * 1000;
const TIERS: readonly string[] = ["backer", "beta", "premium"];
const ignored = (reason: string): WebhookResult => ({ status: "ignored", reason });

function parseDate(v: unknown): Date | null {
  if (v === null || v === undefined || v === "") return null;
  let d: Date;
  if (typeof v === "number") d = new Date(v);
  else if (typeof v === "string") d = /^\d{10,}$/.test(v.trim()) ? new Date(Number(v)) : new Date(v);
  else return null;
  return Number.isNaN(d.getTime()) ? null : d;
}

const posInt = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const asObj = (v: unknown): Record<string, any> => (v && typeof v === "object" ? (v as Record<string, any>) : {});

function commissionCents(amountCents: number, dev: Developer): number {
  const pct = dev.commissionPercent ?? COMMISSION.default;
  return Math.round(((amountCents * pct) / 100) * SPLIT_FEE_FACTOR);
}

/** Claim, run, release the claim if it throws. */
async function claimed(core: CoreService, event: CreemEvent, raw: string, run: () => Promise<WebhookResult>): Promise<WebhookResult> {
  if (!(await core.claimEvent(event.id, raw))) return { status: "duplicate" };
  try {
    return await run();
  } catch (e) {
    try { await core.releaseEvent?.(event.id); } catch { /* the original error matters more */ }
    throw e;
  }
}

function validEvent(e: unknown): e is CreemEvent {
  const o = asObj(e);
  return typeof o.id === "string" && !!o.id && typeof o.eventType === "string";
}

interface Trusted { developer: Developer; userId: string; projectId: string; tier: TierKind }

/** Metadata must name an existing user and a project of the developer who owns the store. */
async function trust(core: CoreService, developer: Developer, metadata: Record<string, any>): Promise<Trusted | string> {
  const userId = str(metadata.userId), projectId = str(metadata.projectId), tier = str(metadata.tier);
  if (!userId || !projectId || !tier) return "missing metadata";
  if (!TIERS.includes(tier)) return "unknown tier";
  const project = await core.getProject(projectId);
  if (!project || project.developerId !== developer.id) return "project does not belong to this store";
  if (!(await core.getUser(userId))) return "unknown user";
  return { developer, userId, projectId, tier: tier as TierKind };
}

/** The paid product must be the one stored for that tier (never trust metadata.tier alone); Premium needs an active Pro developer. */
async function purchaseProblem(core: CoreService, t: Trusted, obj: Record<string, any>, now: Date): Promise<string | null> {
  const productId = str(obj.product) ?? str(asObj(obj.product).id) ?? str(asObj(obj.order).product);
  const stored = await core.getTier(t.projectId, t.tier);
  if (!stored) return "tier not open";
  if (!productId || productId !== stored.creemProductId) return "product does not match tier";
  if (t.tier === "premium" && !isProActive(t.developer, now)) return "premium requires an active Pro developer";
  return null;
}

export async function handleDeveloperStoreEvent(deps: WebhookDeps, storeId: string, event: CreemEvent, raw: string = JSON.stringify(event)): Promise<WebhookResult> {
  const { core } = deps;
  if (!validEvent(event)) return ignored("malformed event");
  const developer = await core.getDeveloperByStoreId(storeId);
  if (!developer) return ignored("unknown store");
  const obj = asObj(event.object);
  const now = (deps.now ?? (() => new Date()))();

  switch (event.eventType) {
    case "checkout.completed": {
      if (obj.subscription || asObj(obj.product).billing_type === "recurring" || asObj(obj.order).type === "recurring") {
        return ignored("subscription checkout handled by subscription.paid");
      }
      const t = await trust(core, developer, asObj(obj.metadata));
      if (typeof t === "string") return ignored(t);
      if (t.tier !== "backer") return ignored("only Backer is sold as a one-time checkout");
      const problem = await purchaseProblem(core, t, obj, now);
      if (problem) return ignored(problem);
      const order = asObj(obj.order);
      const amountCents = posInt(order.amount_paid) ?? posInt(order.amount);
      if (!amountCents) return ignored("no amount");
      const saleKey = str(order.id) ?? event.id;
      return claimed(core, event, raw, async () => {
        await core.recordSale({
          eventId: saleKey, userId: t.userId, projectId: t.projectId, tier: t.tier, amountCents,
          commissionCents: commissionCents(amountCents, developer), splitStatus: developer.splitId ? "split" : "calculated",
        });
        await core.grantEntitlement(t.userId, t.projectId, t.tier, null);
        return { status: "processed" };
      });
    }

    case "subscription.paid": {
      const t = await trust(core, developer, asObj(obj.metadata));
      if (typeof t === "string") return ignored(t);
      if (t.tier === "backer") return ignored("backer is not a subscription tier");
      const problem = await purchaseProblem(core, t, obj, now);
      if (problem) return ignored(problem);
      const tx = asObj(obj.last_transaction);
      const amountCents = posInt(tx.amount_paid) ?? posInt(tx.amount) ?? (await core.getTier(t.projectId, t.tier))?.priceCents ?? null;
      if (!amountCents) return ignored("no amount");
      const periodEnd = parseDate(obj.current_period_end_date) ?? new Date(now.getTime() + FALLBACK_PERIOD_MS);
      // Each renewal is its own sale; the transaction id also lets refund.created find it.
      const saleKey = str(tx.id) ?? event.id;
      return claimed(core, event, raw, async () => {
        await core.recordSale({
          eventId: saleKey, userId: t.userId, projectId: t.projectId, tier: t.tier, amountCents,
          commissionCents: commissionCents(amountCents, developer), splitStatus: developer.splitId ? "split" : "calculated",
        });
        await core.grantEntitlement(t.userId, t.projectId, t.tier, periodEnd);
        return { status: "processed" };
      });
    }

    case "subscription.paused":
    case "subscription.expired":
    case "subscription.canceled": {
      const t = await trust(core, developer, asObj(obj.metadata));
      if (typeof t === "string") return ignored(t);
      let at: Date | null = null; // paused/expired: revoke now
      if (event.eventType === "subscription.canceled") {
        at = parseDate(obj.current_period_end_date); // canceled: access until the period end
        if (!at) return ignored("canceled without a period end");
      }
      return claimed(core, event, raw, async () => {
        await core.revokeEntitlement(t.userId, t.projectId, t.tier, at);
        return { status: "processed" };
      });
    }

    case "refund.created": {
      const meta = asObj(obj.checkout).metadata ?? asObj(obj.subscription).metadata;
      const t = await trust(core, developer, asObj(meta));
      if (typeof t === "string") return ignored(t);
      const order = str(asObj(obj.order).id), tran = str(asObj(obj.transaction).id);
      const saleKey = obj.subscription ? (tran ?? order) : (order ?? tran);
      if (!saleKey) return ignored("refund without order or transaction id");
      return claimed(core, event, raw, async () => {
        await core.reverseSale(saleKey);
        await core.revokeEntitlement(t.userId, t.projectId, t.tier, null);
        return { status: "processed" };
      });
    }

    default:
      return ignored("event type not handled");
  }
}

export async function handlePlatformEvent(deps: WebhookDeps, event: CreemEvent, raw: string = JSON.stringify(event)): Promise<WebhookResult> {
  const { core } = deps;
  if (!validEvent(event)) return ignored("malformed event");
  const kind = event.eventType;
  if (!["subscription.paid", "subscription.paused", "subscription.expired", "subscription.canceled"].includes(kind)) return ignored("event type not handled");
  const obj = asObj(event.object);
  const developerId = str(asObj(obj.metadata).developerId);
  if (!developerId) return ignored("missing metadata.developerId");
  if (!(await core.getDeveloper(developerId))) return ignored("unknown developer");
  const periodEnd = parseDate(obj.current_period_end_date);
  if (kind === "subscription.canceled" && !periodEnd) return ignored("canceled without a period end");
  const now = (deps.now ?? (() => new Date()))();

  return claimed(core, event, raw, async () => {
    if (kind === "subscription.paid") {
      await core.setDeveloperPlan(developerId, "pro", periodEnd ?? new Date(now.getTime() + FALLBACK_PERIOD_MS));
      // Premium can now be sold: open it for every project that is already released (has Beta Pass).
      if (deps.commerce) {
        for (const p of await core.listProjectsByDeveloper(developerId)) {
          if (await core.getTier(p.id, "beta")) await deps.commerce.openSubscriptionTiers(p.id);
        }
      }
    } else if (kind === "subscription.canceled") {
      await core.setDeveloperPlan(developerId, "pro", periodEnd); // Pro until the period ends
    } else {
      await core.setDeveloperPlan(developerId, "free", null);
    }
    return { status: "processed" };
  });
}

// ---- HTTP wrappers (route files only wire dependencies; Next route files may export only handlers) ----

function candidateSecrets(deps: WebhookDeps, own: string | null | undefined): string[] {
  const env = deps.env ?? process.env;
  return [own, env.CREEM_LISTEN_WEBHOOK_SECRET].filter((s): s is string => !!s);
}

async function readEvent(req: Request, secrets: string[]): Promise<{ event: CreemEvent; raw: string } | Response> {
  const raw = await req.text();
  if (!verifyAgainstAny(raw, req.headers.get("creem-signature"), secrets)) return fail("bad_signature", "Signature mismatch.", 401);
  let event: unknown;
  try { event = JSON.parse(raw); } catch { return fail("bad_json", "Body must be JSON.", 400); }
  if (!validEvent(event)) return fail("bad_event", "Not a CREEM event.", 400);
  return { event, raw };
}

async function respond(run: () => Promise<WebhookResult>, event: CreemEvent): Promise<Response> {
  try {
    const r = await run();
    console.info("creem webhook", event.eventType, event.id, r.status);
    return ok(r.status === "ignored" ? { status: r.status, reason: r.reason } : { status: r.status });
  } catch (e) {
    console.error("creem webhook failed", event.eventType, event.id, e instanceof Error ? e.name : "unknown");
    return fail("internal", "Processing failed; retry.", 500);
  }
}

export function createDeveloperWebhookHandler(getDeps: () => WebhookDeps) {
  return async (req: Request, ctx: { params: Promise<{ storeId: string }> }): Promise<Response> => {
    const deps = getDeps();
    const { storeId } = await ctx.params;
    const developer = await deps.core.getDeveloperByStoreId(storeId);
    if (!developer) return fail("not_found", "Not found.", 404);
    let own: string | null = null;
    try { own = developer.webhookSecretEnc ? (deps.decryptSecret ?? decrypt)(developer.webhookSecretEnc) : null; } catch { own = null; }
    // The creem listen session secret only stands in for a store whose own webhook could not be registered (H-A3-002).
    const parsed = await readEvent(req, own ? [own] : candidateSecrets(deps, null));
    if (parsed instanceof Response) return parsed;
    return respond(() => handleDeveloperStoreEvent(deps, storeId, parsed.event, parsed.raw), parsed.event);
  };
}

export function createPlatformWebhookHandler(getDeps: () => WebhookDeps) {
  return async (req: Request): Promise<Response> => {
    const deps = getDeps();
    const own = (deps.env ?? process.env).CREEM_PLATFORM_WEBHOOK_SECRET;
    const parsed = await readEvent(req, candidateSecrets(deps, own));
    if (parsed instanceof Response) return parsed;
    return respond(() => handlePlatformEvent(deps, parsed.event, parsed.raw), parsed.event);
  };
}
