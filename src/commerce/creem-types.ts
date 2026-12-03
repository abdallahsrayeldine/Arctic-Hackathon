// Owner: Agent 3. The CREEM boundary as an interface. Real and mock implementations live in creem-client.ts.
// Every call that acts on a store takes that store's API key; keys never leave src/commerce.

export interface CreemSandbox {
  apiKey: string;
  storeId: string;
  claimToken: string;
  claimUrl: string;
  expiresAt: Date;
}

export interface CreemProductInput {
  name: string;
  description: string;
  priceCents: number;
  currency: "EUR";
  billing: { type: "onetime"; payWhatYouWant?: { suggestedCents: number } } | { type: "recurring"; period: "every-month" };
}

export interface CreemCheckoutInput {
  productId: string;
  successUrl: string;
  metadata: Record<string, string>;
  requestId?: string;
  /** One-time products only (CREEM `custom_price`, cents): the Backer pay-what-you-want amount. */
  customPriceCents?: number;
}

export interface CreemSplit {
  id: string;
  typeReference: string | null;
}

export class CreemError extends Error {
  constructor(public status: number, public code: string, message: string, public retryAfterSeconds: number | null = null) {
    super(message);
  }
}

export interface CreemClient {
  readonly mode: "real" | "mock";
  /** Keyless test store (POST /v1/sandboxes). */
  createSandbox(): Promise<CreemSandbox>;
  createProduct(apiKey: string, p: CreemProductInput): Promise<{ id: string }>;
  /** Split from the developer's store to ours. percent is 5-10. */
  createSplit(apiKey: string, s: { devStoreId: string; platformStoreId: string; percent: number }): Promise<{ id: string }>;
  listSplits(apiKey: string): Promise<CreemSplit[]>;
  deleteSplit(apiKey: string, id: string): Promise<void>;
  /** Registers a webhook endpoint for the store that owns apiKey; returns its signing secret. */
  createWebhook(apiKey: string, w: { url: string; events: string[] }): Promise<{ id: string; secret: string }>;
  createCheckout(apiKey: string, c: CreemCheckoutInput): Promise<{ id: string; checkoutUrl: string }>;
}
