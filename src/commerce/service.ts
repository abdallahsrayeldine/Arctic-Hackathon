// Owner: Agent 3. CommerceService: opens supporter tiers in the developer's own CREEM store and checks the split.
// Never returns or logs store API keys. The word "donate" is never used in product text (CREEM mentor ruling).
import type { CommerceService } from "../contracts/commerce";
import type { CoreService } from "../contracts/core";
import { LIMITS, PRICES } from "../contracts/rules";
import type { Developer, Project, TierKind } from "../contracts/types";
import { decrypt } from "../core/crypto";
import { HttpError } from "../core/http";
import type { CreemClient, CreemProductInput } from "./creem-types";

export interface CommerceDeps {
  core: CoreService;
  creem: CreemClient;
  now?: () => Date;
}

/** Pro counts while the period has not ended (null period end = no end recorded). */
export function isProActive(dev: Developer, now: Date = new Date()): boolean {
  return dev.plan === "pro" && LIMITS.pro.sellPremium && (dev.planPeriodEnd === null || dev.planPeriodEnd.getTime() > now.getTime());
}

const inFlight = new Map<string, Promise<void>>();

export function createCommerceService(deps: CommerceDeps): CommerceService {
  const { core, creem } = deps;
  const now = () => (deps.now ?? (() => new Date()))();

  async function load(projectId: string): Promise<{ project: Project; dev: Developer; apiKey: string }> {
    const project = await core.getProject(projectId);
    if (!project) throw new HttpError(404, "project_not_found", "Project not found.");
    const dev = await core.getDeveloper(project.developerId);
    if (!dev || !dev.storeId || !dev.apiKeyEnc) throw new HttpError(409, "store_missing", "Create your store before opening supporter tiers.");
    return { project, dev, apiKey: decrypt(dev.apiKeyEnc) };
  }

  async function ensureTier(projectId: string, kind: TierKind, apiKey: string, product: CreemProductInput) {
    if (await core.getTier(projectId, kind)) return;
    const key = `${projectId}|${kind}`;
    const running = inFlight.get(key);
    if (running) return running;
    const p = (async () => {
      if (await core.getTier(projectId, kind)) return;
      const created = await creem.createProduct(apiKey, product);
      await core.setTier({ projectId, kind, creemProductId: created.id, priceCents: product.priceCents });
    })().finally(() => inFlight.delete(key));
    inFlight.set(key, p);
    return p;
  }

  return {
    async openBackerTier(projectId) {
      const { project, apiKey } = await load(projectId);
      await ensureTier(projectId, "backer", apiKey, {
        name: `${project.name} Backer`,
        description: `Thank you for joining the ${project.name} community: backer badge, backer devlogs, roadmap vote, rewards and every stable release.`,
        priceCents: PRICES.backerMin,
        currency: "EUR",
        billing: { type: "onetime", payWhatYouWant: { suggestedCents: PRICES.backerSuggested } },
      });
    },

    async openSubscriptionTiers(projectId) {
      const { project, dev, apiKey } = await load(projectId);
      await ensureTier(projectId, "beta", apiKey, {
        name: `${project.name} Beta Pass`,
        description: `Everything in Backer, plus beta releases of ${project.name} to run yourself.`,
        priceCents: PRICES.beta,
        currency: "EUR",
        billing: { type: "recurring", period: "every-month" },
      });
      if (isProActive(dev, now())) {
        await ensureTier(projectId, "premium", apiKey, {
          name: `${project.name} Premium`,
          description: `Everything in Beta Pass, plus playing and testing beta builds of ${project.name} in the Mergeyard sandbox.`,
          priceCents: PRICES.premium,
          currency: "EUR",
          billing: { type: "recurring", period: "every-month" },
        });
      }
    },

    async isSplitHealthy(developerId) {
      const dev = await core.getDeveloper(developerId);
      if (!dev || !dev.splitId) return false;
      if (creem.mode === "mock") return true;
      if (!dev.apiKeyEnc) return false;
      try {
        return (await creem.listSplits(decrypt(dev.apiKeyEnc))).some((s) => s.id === dev.splitId);
      } catch (e) {
        // A CREEM outage must not pause developers. Name and status only: messages could echo request data.
        const status = (e as { status?: unknown } | null)?.status;
        console.warn("commerce: split health check failed, assuming healthy", e instanceof Error ? e.name : "unknown", typeof status === "number" ? status : "");
        return true;
      }
    },
  };
}
