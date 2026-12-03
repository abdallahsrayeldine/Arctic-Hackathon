// Owner: Agent 3. CREEM REST client: real (injected fetch) and mock. Only this folder may talk to CREEM.
// Field names verified against docs.creem.io on 3 Dec 2026 (create-product, create-checkout, create-split,
// list-splits, delete-split, create-webhook, sandbox). Nothing here has been run against the live API yet: UNVERIFIED
// until scripts/smoke-creem.ts passes. API keys are never put into errors or logs.
import { z } from "zod";
import { isValidCommission } from "../contracts/rules";
import {
  CreemError,
  type CreemCheckoutInput,
  type CreemClient,
  type CreemProductInput,
  type CreemSandbox,
  type CreemSplit,
} from "./creem-types";

export const CREEM_TEST_BASE_URL = "https://test-api.creem.io";
const USER_AGENT = "mergeyard/0.1";
const MAX_RETRY_WAIT_S = 5;

export interface CreemClientOptions {
  fetch?: typeof fetch;
  baseUrl?: string;
  /** Injectable for tests; defaults to setTimeout. */
  sleep?: (ms: number) => Promise<void>;
}

// CREEM rules from the create-product docs: price is 0 or >= 100 cents; suggested_price >= price.
function assertProductRules(p: CreemProductInput) {
  if (!Number.isInteger(p.priceCents) || (p.priceCents !== 0 && p.priceCents < 100)) throw new RangeError("CREEM price must be an integer of at least 100 cents");
  if (p.billing.type === "onetime" && p.billing.payWhatYouWant && p.billing.payWhatYouWant.suggestedCents < p.priceCents) {
    throw new RangeError("suggested price must be at least the minimum price");
  }
}
function assertCommission(percent: number) {
  if (!isValidCommission(percent)) throw new RangeError("commission percent must be an integer from 5 to 10");
}

const sandboxResponse = z.object({ apiKey: z.string(), storeId: z.string(), claimToken: z.string(), claimUrl: z.string(), expiresAt: z.string() });
const idResponse = z.object({ id: z.string() });
const webhookResponse = z.object({ id: z.string(), secret: z.string().min(1) });
const checkoutResponse = z.object({ id: z.string(), checkout_url: z.string() });
const splitListResponse = z.object({
  items: z.array(z.object({ id: z.string(), type_reference: z.string().nullable().optional() })),
  pagination: z.object({ next_page: z.number().nullable().optional() }).partial().optional(),
});

const scrub = (text: string, apiKey?: string) => (apiKey ? text.split(apiKey).join("[redacted]") : text);

export function createCreemClient(opts: CreemClientOptions = {}): CreemClient {
  const baseUrl = (opts.baseUrl ?? CREEM_TEST_BASE_URL).replace(/\/$/, "");
  const doFetch: typeof fetch = opts.fetch ?? ((...a) => globalThis.fetch(...a));
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  async function attempt(path: string, method: string, apiKey: string | undefined, body: unknown) {
    const headers: Record<string, string> = { "Content-Type": "application/json", "User-Agent": USER_AGENT };
    if (apiKey) headers["x-api-key"] = apiKey;
    try {
      return await doFetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      // Never forward the underlying message: it could echo request headers.
      throw new CreemError(0, "network_error", `CREEM request failed: ${method} ${path}`);
    }
  }

  async function toError(res: Response, apiKey?: string): Promise<CreemError> {
    const ra = Number(res.headers.get("retry-after"));
    const retryAfterSeconds = Number.isFinite(ra) && res.headers.get("retry-after") !== null ? ra : null;
    let code = `http_${res.status}`;
    let message = `CREEM returned ${res.status}`;
    try {
      const j = (await res.json()) as { error?: unknown; message?: unknown };
      if (typeof j.error === "string") code = j.error;
      if (Array.isArray(j.message)) message = j.message.map(String).join("; ");
      else if (typeof j.message === "string") message = j.message;
    } catch {
      /* non-JSON body: keep defaults */
    }
    return new CreemError(res.status, code, scrub(message, apiKey), retryAfterSeconds);
  }

  async function request<T>(path: string, o: { method?: string; apiKey?: string; body?: unknown; schema?: z.ZodType<T> }): Promise<T> {
    const method = o.method ?? "GET";
    let res = await attempt(path, method, o.apiKey, o.body);
    if (res.status === 429 || res.status === 503) {
      const ra = Number(res.headers.get("retry-after"));
      const waitS = Math.min(Number.isFinite(ra) && ra >= 0 ? ra : 1, MAX_RETRY_WAIT_S);
      await sleep(waitS * 1000);
      res = await attempt(path, method, o.apiKey, o.body);
    }
    if (!res.ok) throw await toError(res, o.apiKey);
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new CreemError(502, "bad_response", `CREEM returned a non-JSON body for ${method} ${path}`);
    }
    if (!o.schema) return json as T;
    const parsed = o.schema.safeParse(json);
    if (!parsed.success) throw new CreemError(502, "bad_response", `CREEM response for ${method} ${path} is missing expected fields`);
    return parsed.data;
  }

  return {
    mode: "real",

    async createSandbox(): Promise<CreemSandbox> {
      const r = await request("/v1/sandboxes", { method: "POST", schema: sandboxResponse });
      return { apiKey: r.apiKey, storeId: r.storeId, claimToken: r.claimToken, claimUrl: r.claimUrl, expiresAt: new Date(r.expiresAt) };
    },

    async createProduct(apiKey, p) {
      assertProductRules(p);
      const body: Record<string, unknown> = {
        name: p.name,
        description: p.description,
        price: p.priceCents,
        currency: p.currency,
        billing_type: p.billing.type,
      };
      if (p.billing.type === "recurring") body.billing_period = p.billing.period;
      else if (p.billing.payWhatYouWant) {
        body.pay_what_you_want = true;
        body.suggested_price = p.billing.payWhatYouWant.suggestedCents;
      }
      const r = await request("/v1/products", { method: "POST", apiKey, body, schema: idResponse });
      return { id: r.id };
    },

    async createSplit(apiKey, s) {
      assertCommission(s.percent);
      const body = {
        description: "Mergeyard commission",
        type: "store",
        type_reference: s.devStoreId,
        recipients: [{ recipient_type: "store", recipient_reference: s.platformStoreId, amount: s.percent }],
      };
      const r = await request("/v1/splits", { method: "POST", apiKey, body, schema: idResponse });
      return { id: r.id };
    },

    async listSplits(apiKey): Promise<CreemSplit[]> {
      const out: CreemSplit[] = [];
      let page = 1;
      for (let i = 0; i < 20; i++) {
        const r = await request(`/v1/splits?page_number=${page}&page_size=50`, { apiKey, schema: splitListResponse });
        for (const it of r.items) out.push({ id: it.id, typeReference: it.type_reference ?? null });
        const next = r.pagination?.next_page;
        if (!next) break;
        page = next;
      }
      return out;
    },

    async deleteSplit(apiKey, id) {
      await request(`/v1/splits/${encodeURIComponent(id)}`, { method: "DELETE", apiKey });
    },

    async createWebhook(apiKey, w) {
      const body = { url: w.url, name: "Mergeyard", delivery_mode: "http", events: w.events };
      const r = await request("/v1/webhooks", { method: "POST", apiKey, body, schema: webhookResponse });
      return { id: r.id, secret: r.secret };
    },

    async createCheckout(apiKey, c: CreemCheckoutInput) {
      const body: Record<string, unknown> = { product_id: c.productId };
      if (c.requestId) body.request_id = c.requestId;
      if (c.customPriceCents !== undefined) body.custom_price = c.customPriceCents;
      body.success_url = c.successUrl;
      body.metadata = c.metadata;
      const r = await request("/v1/checkouts", { method: "POST", apiKey, body, schema: checkoutResponse });
      return { id: r.id, checkoutUrl: r.checkout_url };
    },
  };
}

export function createMockCreemClient(): CreemClient {
  let sandboxes = 0, products = 0, splits = 0, webhooks = 0, checkouts = 0;
  const splitsByKey = new Map<string, Array<CreemSplit>>();
  return {
    mode: "mock",
    async createSandbox() {
      sandboxes += 1;
      splitsByKey.set(`creem_test_mock_${sandboxes}`, []);
      return {
        apiKey: `creem_test_mock_${sandboxes}`,
        storeId: `mock_sto_${sandboxes}`,
        claimToken: `creem_claim_mock_${sandboxes}`,
        claimUrl: "https://creem.io/claim",
        expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
      };
    },
    async createProduct(_apiKey, p) {
      assertProductRules(p);
      products += 1;
      return { id: `mock_prod_${products}` };
    },
    async createSplit(apiKey, s) {
      assertCommission(s.percent);
      splits += 1;
      const id = `mock_split_${splits}`;
      splitsByKey.set(apiKey, [...(splitsByKey.get(apiKey) ?? []), { id, typeReference: s.devStoreId }]);
      return { id };
    },
    async listSplits(apiKey) {
      return [...(splitsByKey.get(apiKey) ?? [])];
    },
    async deleteSplit(apiKey, id) {
      splitsByKey.set(apiKey, (splitsByKey.get(apiKey) ?? []).filter((s) => s.id !== id));
    },
    async createWebhook() {
      webhooks += 1;
      return { id: `mock_wh_${webhooks}`, secret: `whsec_mock_${webhooks}` };
    },
    async createCheckout(_apiKey, c) {
      checkouts += 1;
      const id = `mock_chk_${checkouts}`;
      const q = new URLSearchParams({ checkoutId: id, productId: c.productId, successUrl: c.successUrl });
      for (const [k, v] of Object.entries(c.metadata)) q.set(`metadata_${k}`, v);
      const base = process.env.APP_URL || "http://localhost:3000";
      return { id, checkoutUrl: `${base}/checkout/mock?${q.toString()}` };
    },
  };
}

/** Mock only when MERGEYARD_MOCK=1. Developer stores are keyless sandboxes, so the real client needs no platform key. */
export function getCreemClient(): CreemClient {
  if (process.env.MERGEYARD_MOCK === "1") return createMockCreemClient();
  return createCreemClient({});
}
