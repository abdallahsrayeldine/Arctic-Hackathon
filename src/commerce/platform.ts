// Owner: Agent 3. Platform (Mergeyard) CREEM credentials and the Pro product.
// A live-mode key is never used: everything runs against the CREEM test API.
import { PRICES } from "../contracts/rules";
import type { CreemClient } from "./creem-types";

export const MOCK_PLATFORM_KEY = "creem_test_mock_platform";
export const MOCK_PRO_PRODUCT_ID = "mock_prod_pro";

/** The platform key only if it is a test-mode key; otherwise null (never send a live key anywhere). */
export function usablePlatformKey(env: Record<string, string | undefined> = process.env): string | null {
  const k = env.CREEM_PLATFORM_API_KEY?.trim();
  return k && k.startsWith("creem_test_") ? k : null;
}

const g = globalThis as unknown as { __proProductId?: string; __proProductPending?: Promise<string> };

/** Test hook. */
export function resetPlatformCache() {
  delete g.__proProductId;
  delete g.__proProductPending;
}

/** Credentials for selling Pro, or null when the platform store is not usable (real mode without a test key). */
export async function resolveProCredentials(creem: CreemClient, env: Record<string, string | undefined> = process.env): Promise<{ apiKey: string; productId: string } | null> {
  if (creem.mode === "mock") return { apiKey: MOCK_PLATFORM_KEY, productId: env.CREEM_PLATFORM_PRO_PRODUCT_ID || MOCK_PRO_PRODUCT_ID };
  const apiKey = usablePlatformKey(env);
  if (!apiKey) return null;
  const configured = env.CREEM_PLATFORM_PRO_PRODUCT_ID?.trim();
  if (configured) return { apiKey, productId: configured };
  if (g.__proProductId) return { apiKey, productId: g.__proProductId };
  g.__proProductPending ??= creem
    .createProduct(apiKey, {
      name: "Mergeyard Pro",
      description: "Monthly subscription: beta builds and early-access versions to test locally or in boat sandboxes, more research, agent tests and sandbox minutes, and Premium tier sales.",
      priceCents: PRICES.proMonthly,
      currency: "EUR",
      billing: { type: "recurring", period: "every-month" },
    })
    .then((p) => (g.__proProductId = p.id))
    .finally(() => { delete g.__proProductPending; });
  return { apiKey, productId: await g.__proProductPending };
}
