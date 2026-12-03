// Run by hand: npx tsx scripts/smoke-creem.ts [--save-fixtures]
// Talks ONLY to the CREEM test API (https://test-api.creem.io). Prints ids and PASS/FAIL per step.
// Never prints API keys, claim tokens or webhook secrets. Uses throwaway keyless sandbox stores.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createCreemClient, CREEM_TEST_BASE_URL } from "../src/commerce/creem-client";
import { CreemError, type CreemClient } from "../src/commerce/creem-types";
import { PRICES } from "../src/contracts/rules";

if (existsSync(".env.local")) {
  try { process.loadEnvFile(".env.local"); } catch { /* unreadable env file: carry on with the process env */ }
}

const saveFixtures = process.argv.includes("--save-fixtures");
const appUrl = process.env.APP_URL || "http://localhost:3000";

// Redaction for saved fixtures: any value under a key/token/secret-like field, plus any known secret string.
const secrets = new Set<string>();
const SENSITIVE = /key|token|secret/i;
function redact(v: unknown, field = ""): unknown {
  if (typeof v === "string") {
    if (SENSITIVE.test(field) && field !== "claimUrl") return "REDACTED";
    let s = v;
    for (const sec of secrets) if (sec) s = s.split(sec).join("REDACTED");
    return s;
  }
  if (Array.isArray(v)) return v.map((x) => redact(x, field));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redact(x, k)]));
  return v;
}

// Records raw response bodies per endpoint so the parser can be tested against real shapes.
const recorded: Record<string, Array<{ status: number; body: unknown }>> = {};
const recordingFetch: typeof fetch = async (input, init) => {
  const url = String(input);
  if (!url.startsWith(CREEM_TEST_BASE_URL + "/")) throw new Error("smoke-creem refuses to call anything but the CREEM test API");
  const res = await fetch(input, init);
  try {
    const body = await res.clone().json();
    for (const k of ["apiKey", "claimToken", "secret"]) if (body && typeof body[k] === "string") secrets.add(body[k]);
    const endpoint = new URL(url).pathname.replace(/^\/v1\//, "").replace(/\/.*$/, "");
    (recorded[endpoint] ??= []).push({ status: res.status, body });
  } catch { /* non-JSON body: nothing to record */ }
  return res;
};

const results: Array<[string, boolean]> = [];
async function step<T>(name: string, fn: () => Promise<T>, show?: (r: T) => string): Promise<T | undefined> {
  try {
    const r = await fn();
    console.log(`PASS  ${name}${show ? ` -> ${show(r)}` : ""}`);
    results.push([name, true]);
    return r;
  } catch (e) {
    const msg = e instanceof CreemError ? `HTTP ${e.status} ${e.code}: ${e.message}` : String((e as Error).message);
    console.log(`FAIL  ${name} -> ${msg}${e instanceof CreemError && e.retryAfterSeconds != null ? ` (retry after ${e.retryAfterSeconds}s)` : ""}`);
    results.push([name, false]);
    return undefined;
  }
}

async function main() {
  const creem: CreemClient = createCreemClient({ fetch: recordingFetch, baseUrl: CREEM_TEST_BASE_URL });
  console.log(`CREEM smoke against ${CREEM_TEST_BASE_URL} (test API only)`);

  let platformKey = process.env.CREEM_PLATFORM_API_KEY || "";
  let platformStoreId = process.env.CREEM_PLATFORM_STORE_ID || "";
  if (platformKey && !platformKey.startsWith("creem_test_")) {
    console.log("platform key is not a test key; skipping platform steps (using a throwaway platform sandbox instead)");
    platformKey = "";
    platformStoreId = "";
  }
  if (platformKey) secrets.add(platformKey);

  const dev = await step("create developer sandbox (keyless)", () => creem.createSandbox(), (s) => `store ${s.storeId}, expires ${s.expiresAt.toISOString()}`);
  if (dev) { secrets.add(dev.apiKey); secrets.add(dev.claimToken); }

  let platform: { apiKey: string; storeId: string } | undefined;
  if (platformKey && platformStoreId) {
    platform = { apiKey: platformKey, storeId: platformStoreId };
    console.log(`INFO  using platform test key from env, store ${platformStoreId}`);
  } else {
    if (platformKey) console.log("INFO  CREEM_PLATFORM_STORE_ID missing; using a throwaway platform sandbox");
    const p = await step("create platform sandbox (keyless)", () => creem.createSandbox(), (s) => `store ${s.storeId}`);
    if (p) { secrets.add(p.apiKey); secrets.add(p.claimToken); platform = { apiKey: p.apiKey, storeId: p.storeId }; }
  }
  if (!dev || !platform) { console.log("Cannot continue without both stores."); return finish(); }

  const backer = await step("create PWYW Backer product (min 300, suggested 1000, one-time)", () =>
    creem.createProduct(dev.apiKey, { name: "Backer", description: "Back this project. Pay what you want, minimum 3 EUR.", priceCents: PRICES.backerMin, currency: "EUR", billing: { type: "onetime", payWhatYouWant: { suggestedCents: PRICES.backerSuggested } } }), (r) => r.id);
  await step("create monthly Beta Pass product (800, every-month)", () =>
    creem.createProduct(dev.apiKey, { name: "Beta Pass", description: "Beta releases every month.", priceCents: PRICES.beta, currency: "EUR", billing: { type: "recurring", period: "every-month" } }), (r) => r.id);
  await step("create Pro product in platform store (2900, every-month)", () =>
    creem.createProduct(platform.apiKey, { name: "Mergeyard Pro", description: "Pro developer plan.", priceCents: PRICES.proMonthly, currency: "EUR", billing: { type: "recurring", period: "every-month" } }), (r) => r.id);

  // Docs: a split needs the owner's store to hold at least one product, so products come first.
  const split = await step("create split dev store -> platform store (10%) on UNCLAIMED sandbox", () =>
    creem.createSplit(dev.apiKey, { devStoreId: dev.storeId, platformStoreId: platform.storeId, percent: 10 }), (r) => r.id);

  const listed = await step("list splits", () => creem.listSplits(dev.apiKey), (r) => `${r.length} split(s): ${r.map((s) => `${s.id} (${s.typeReference})`).join(", ")}`);
  if (split && listed) await step("created split appears in list", async () => { if (!listed.some((s) => s.id === split.id)) throw new Error("split missing from list"); return true; });

  if (backer) {
    await step("create checkout URL for Backer", () =>
      creem.createCheckout(dev.apiKey, { productId: backer.id, successUrl: `${appUrl}/checkout/success`, metadata: { userId: "smoke-user", projectId: "smoke-project", tier: "backer" }, requestId: `smoke-${Date.now()}` }), (r) => `${r.id} ${r.checkoutUrl}`);
    await step("create Backer checkout with custom_price 2500 (pay what you want amount)", () =>
      creem.createCheckout(dev.apiKey, { productId: backer.id, successUrl: `${appUrl}/checkout/success`, metadata: { userId: "smoke-user", projectId: "smoke-project", tier: "backer" }, requestId: `smoke-pwyw-${Date.now()}`, customPriceCents: 2500 }), (r) => `${r.id} ${r.checkoutUrl}`);
  }

  await step("register webhook (APP_URL based; CREEM may require HTTPS)", () =>
    creem.createWebhook(dev.apiKey, { url: `${appUrl}/api/webhooks/creem/${dev.storeId}`, events: ["checkout.completed", "subscription.paid", "subscription.paused", "subscription.expired", "subscription.canceled", "refund.created"] }), (r) => `${r.id} (secret received: ${r.secret.length > 0})`);

  if (split) {
    await step("delete split", () => creem.deleteSplit(dev.apiKey, split.id));
    await step("deleted split no longer listed", async () => { if ((await creem.listSplits(dev.apiKey)).some((s) => s.id === split.id)) throw new Error("still listed"); return true; });
  }

  console.log("\nQUESTION: does an unclaimed sandbox allow a split?");
  console.log(split ? "ANSWER: YES, POST /v1/splits succeeded on an unclaimed sandbox (note: docs say live use needs verified stores)." : "ANSWER: NO or not testable, the split step failed (see FAIL line above).");
  return finish();
}

function finish() {
  if (saveFixtures) {
    mkdirSync("tests/commerce/fixtures", { recursive: true });
    for (const [endpoint, entries] of Object.entries(recorded)) {
      const file = `tests/commerce/fixtures/creem-live-${endpoint}.json`;
      writeFileSync(file, JSON.stringify(redact(entries), null, 2) + "\n");
      console.log(`wrote ${file} (redacted)`);
    }
  } else {
    console.log("\n(run with --save-fixtures to store redacted real responses)");
  }
  const failed = results.filter(([, ok]) => !ok);
  console.log(`\n${results.length - failed.length}/${results.length} steps passed`);
  if (failed.length) process.exitCode = 1;
}

main().catch((e) => { console.error(String((e as Error).message)); process.exit(1); });
