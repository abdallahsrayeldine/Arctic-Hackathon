// Owner: Agent 3. Route handler factories (route files may only export HTTP methods): supporter checkout,
// Pro checkout and tier opening. Price and product always come from the server, never from the client.
import { randomUUID } from "node:crypto";
import type { CoreService } from "../contracts/core";
import { Body, type CheckoutView } from "../contracts/api";
import { PRICES } from "../contracts/rules";
import type { TierKind } from "../contracts/types";
import { decrypt } from "../core/crypto";
import { HttpError, ok, parseBody, requireDeveloper, requireUser, route } from "../core/http";
import type { CommerceService } from "../contracts/commerce";
import type { CreemClient } from "./creem-types";
import { resolveProCredentials } from "./platform";
import { isProActive } from "./service";

export interface CheckoutDeps {
  core: CoreService;
  creem: CreemClient;
  appUrl: string;
  now?: () => Date;
  requestId?: () => string;
}
const base = (d: CheckoutDeps) => d.appUrl.replace(/\/$/, "");

export function createCheckoutHandler(getDeps: () => CheckoutDeps) {
  return route(async (req) => {
    const deps = getDeps();
    const { core, creem } = deps;
    const user = await requireUser(req, core);
    const body = await parseBody(req, Body.checkout);
    const project = await core.getProject(body.projectId);
    if (!project) throw new HttpError(404, "project_not_found", "Project not found.");
    const tier = await core.getTier(project.id, body.tier);
    if (!tier) throw new HttpError(409, "tier_closed", "This tier is not open yet.");
    const dev = await core.getDeveloper(project.developerId);
    if (!dev || !dev.apiKeyEnc) throw new HttpError(409, "store_missing", "The developer has no store yet.");
    if (body.tier === "premium" && !isProActive(dev, (deps.now ?? (() => new Date()))())) {
      throw new HttpError(403, "premium_requires_pro", "Premium is only sold by developers on Pro.");
    }
    const c = await creem.createCheckout(decrypt(dev.apiKeyEnc), {
      productId: tier.creemProductId,
      successUrl: `${base(deps)}/checkout/success?projectId=${encodeURIComponent(project.id)}&tier=${body.tier}`,
      metadata: { userId: user.id, projectId: project.id, tier: body.tier },
      requestId: (deps.requestId ?? randomUUID)(),
      // Pay what you want: only Backer is one-time; Beta/Premium keep their fixed price. Body.checkout enforces min 300.
      ...(body.tier === "backer" && body.amountCents !== undefined ? { customPriceCents: Math.max(body.amountCents, PRICES.backerMin) } : {}),
    });
    return ok<CheckoutView>({ checkoutUrl: c.checkoutUrl });
  });
}

export interface ProDeps {
  core: CoreService;
  creem: CreemClient;
  appUrl: string;
  env?: Record<string, string | undefined>;
  requestId?: () => string;
}

export function createProCheckoutHandler(getDeps: () => ProDeps) {
  return route(async (req) => {
    const deps = getDeps();
    const { developer } = await requireDeveloper(req, deps.core);
    const creds = await resolveProCredentials(deps.creem, deps.env);
    if (!creds) {
      throw new HttpError(503, "platform_store_unavailable", "The Mergeyard store is not connected in test mode yet, so Pro cannot be bought right now.");
    }
    const c = await deps.creem.createCheckout(creds.apiKey, {
      productId: creds.productId,
      successUrl: `${deps.appUrl.replace(/\/$/, "")}/checkout/success?pro=1`,
      metadata: { developerId: developer.id },
      requestId: (deps.requestId ?? randomUUID)(),
    });
    return ok<CheckoutView>({ checkoutUrl: c.checkoutUrl });
  });
}

export interface TiersDeps { core: CoreService; commerce: CommerceService }
export const TIER_KINDS: TierKind[] = ["backer", "beta", "premium"];

export function createTiersHandler(getDeps: () => TiersDeps) {
  return route(async (req, ctx: { params: Promise<{ id: string }> }) => {
    const { core, commerce } = getDeps();
    const { id } = await ctx.params;
    const { developer } = await requireDeveloper(req, core);
    const project = await core.getProject(id);
    if (!project) throw new HttpError(404, "project_not_found", "Project not found.");
    if (project.developerId !== developer.id) throw new HttpError(403, "not_your_project", "This is not your project.");
    await commerce.openBackerTier(project.id);
    const tiers: { kind: TierKind; priceCents: number }[] = [];
    for (const kind of TIER_KINDS) {
      const t = await core.getTier(project.id, kind);
      if (t) tiers.push({ kind, priceCents: t.priceCents });
    }
    return ok({ tiers });
  });
}
