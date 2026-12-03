// Owner: Agent 3. Free developer onboarding: sandbox store + commission split to our platform store + webhook.
// Safe to call twice. Never returns or logs the store API key or webhook secret.
import type { CoreService } from "../contracts/core";
import { isValidCommission } from "../contracts/rules";
import { Body } from "../contracts/api";
import { decrypt, encrypt } from "../core/crypto";
import { HttpError, ok, parseBody, requireDeveloper, route } from "../core/http";
import type { CreemClient } from "./creem-types";

export const WEBHOOK_EVENTS = ["checkout.completed", "subscription.paid", "subscription.paused", "subscription.expired", "subscription.canceled", "refund.created"];
export const CLAIM_URL = "https://creem.io/claim";

export interface OnboardingDeps {
  core: CoreService;
  creem: CreemClient;
  platformStoreId: string | null;
  appUrl: string;
  now?: () => Date;
}
export interface OnboardingResult { splitStatus: "split" | "calculated"; claimUrl: string; claimToken: string }

const inFlight = new Map<string, Promise<OnboardingResult>>();

export async function onboardDeveloperStore(deps: OnboardingDeps, developerId: string, input: { commissionPercent: number; consent: boolean }): Promise<OnboardingResult> {
  if (input.consent !== true) throw new HttpError(400, "consent_required", "Consent to the commission is required before the store is created.");
  if (!isValidCommission(input.commissionPercent)) throw new HttpError(400, "invalid_commission", "Commission must be a whole number from 5 to 10.");
  // Two parallel calls for one developer must not create two sandboxes.
  const running = inFlight.get(developerId);
  if (running) return running;
  const p = run(deps, developerId, input.commissionPercent).finally(() => inFlight.delete(developerId));
  inFlight.set(developerId, p);
  return p;
}

async function run(deps: OnboardingDeps, developerId: string, percent: number): Promise<OnboardingResult> {
  const { core, creem } = deps;
  const now = (deps.now ?? (() => new Date()))();
  const dev = await core.getDeveloper(developerId);
  if (!dev) throw new HttpError(403, "not_developer", "Only developers can do this.");

  let storeId: string, apiKey: string, claimToken: string, expiresAt: Date | null;
  let apiKeyEnc: string, claimTokenEnc: string;
  let splitId = dev.splitId;
  let webhookSecretEnc = dev.webhookSecretEnc;

  if (dev.storeId && dev.apiKeyEnc && dev.claimTokenEnc) {
    storeId = dev.storeId;
    apiKey = decrypt(dev.apiKeyEnc);
    claimToken = decrypt(dev.claimTokenEnc);
    apiKeyEnc = dev.apiKeyEnc;
    claimTokenEnc = dev.claimTokenEnc;
    expiresAt = dev.storeExpiresAt;
  } else {
    const sb = await creem.createSandbox();
    storeId = sb.storeId;
    apiKey = sb.apiKey;
    claimToken = sb.claimToken;
    expiresAt = sb.expiresAt;
    apiKeyEnc = encrypt(apiKey);
    claimTokenEnc = encrypt(claimToken);
    splitId = null;
    webhookSecretEnc = null;
    // Persist at once so a later failure cannot orphan the sandbox.
    await core.saveDeveloperStore(developerId, { storeId, apiKeyEnc, claimTokenEnc, webhookSecretEnc, storeExpiresAt: expiresAt, splitId, commissionPercent: percent, commissionAcceptedAt: now });
  }

  // Split: keep when unchanged, delete + recreate when the commission changed (CREEM has no update call).
  if (splitId && dev.commissionPercent !== percent) {
    try { await creem.deleteSplit(apiKey, splitId); } catch (e) { warn("split delete failed", e); }
    splitId = null;
  }
  if (!splitId && deps.platformStoreId) {
    try {
      splitId = (await creem.createSplit(apiKey, { devStoreId: storeId, platformStoreId: deps.platformStoreId, percent })).id;
    } catch (e) { warn("split create failed; commission will be shown as calculated", e); splitId = null; }
  }

  if (!webhookSecretEnc) {
    try {
      const wh = await creem.createWebhook(apiKey, { url: `${deps.appUrl.replace(/\/$/, "")}/api/webhooks/creem/${storeId}`, events: WEBHOOK_EVENTS });
      webhookSecretEnc = encrypt(wh.secret);
    } catch (e) { warn("webhook registration failed", e); webhookSecretEnc = null; }
  }

  await core.saveDeveloperStore(developerId, { storeId, apiKeyEnc, claimTokenEnc, webhookSecretEnc, storeExpiresAt: expiresAt, splitId, commissionPercent: percent, commissionAcceptedAt: now });
  return { splitStatus: splitId ? "split" : "calculated", claimUrl: CLAIM_URL, claimToken };
}

// Name and status only: error messages from the partner could echo request data.
function warn(what: string, e: unknown) {
  const status = (e as { status?: unknown } | null)?.status;
  console.warn(`onboarding: ${what}`, e instanceof Error ? e.name : "unknown", typeof status === "number" ? status : "");
}

/** Route handler factory (kept here because Next route files may only export HTTP methods). */
export function createStoreHandler(getDeps: () => OnboardingDeps) {
  return route(async (req) => {
    const deps = getDeps();
    const { developer } = await requireDeveloper(req, deps.core);
    const body = await parseBody(req, Body.developerStore);
    return ok(await onboardDeveloperStore(deps, developer.id, body));
  });
}
