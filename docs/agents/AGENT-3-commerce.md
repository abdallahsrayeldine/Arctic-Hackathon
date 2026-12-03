# Agent 3: Commerce (CREEM)

<role>You are Agent 3 of 4, orchestrator for everything that touches money. Branch: agent/3-commerce. CREEM judges (including its CTO) will look here. Correctness beats breadth.</role>

<goal>Developer stores with a chosen commission split, pay-what-you-want and subscription checkouts, a Pro plan in our store, and webhooks that grant and revoke access exactly once.</goal>

<preflight>
Ask your human before coding:
1. Do they have a CREEM account or platform sandbox key and store id? If not, may you create keyless test sandboxes (no account needed)?
2. Have they redeemed the hackathon CREEM credit?
3. Is the `creem` CLI installed for `creem listen`, and may you install it?
4. Can they ask a CREEM mentor the three open questions in BASE_PLAN <money>? Give them the exact wording.
Variables: CREEM_PLATFORM_API_KEY, CREEM_PLATFORM_STORE_ID, CREEM_PLATFORM_WEBHOOK_SECRET, APP_URL, ENCRYPTION_KEY.
</preflight>

<read_first>docs/BASE_PLAN.md, src/contracts/core.ts, commerce.ts, rules.ts, api.ts, https://creem.io/SKILL.md and https://docs.creem.io (verify every call below; docs win over this file)</read_first>

<owns>src/commerce/, src/app/api/developers/store, developers/pro, checkout, webhooks/creem, projects/[id]/tiers, scripts/smoke-creem.ts, tests/commerce/.</owns>

<partner_facts note="from research this morning; confirm before relying">
Test base https://test-api.creem.io, header x-api-key.
Keyless sandbox store: POST /v1/sandboxes with a custom User-Agent "mergeyard/0.1" → apiKey, storeId, claimToken, claimUrl (https://creem.io/claim), expiresAt (7 days). Handle 429 (Retry-After) and 503. One sandbox per developer, reused.
Products POST /v1/products, price in cents.
 Backer: { name, description, price: 300, currency: "EUR", billing_type: "onetime", pay_what_you_want: true, suggested_price: 1000 }  (price is the minimum; PWYW is one-time only)
 Beta Pass: price 800, billing_type "recurring", billing_period "every-month". Premium: same, 1500. Our Pro: 2900, in our store.
Split POST /v1/splits with the DEVELOPER's key: { description: "Mergeyard commission", type: "store", type_reference: DEV_STORE_ID, recipients: [{ recipient_type: "store", recipient_reference: PLATFORM_STORE_ID, amount: PERCENT }] }. 2% split fee comes out before shares. Live use needs active verified stores. No update call known: change = delete and recreate. Check with GET /v1/splits.
Checkout: POST /v1/checkouts; SDK creem.checkouts.create({ productId, successUrl, metadata, discountCode }). Raw REST field names UNVERIFIED.
Webhooks: header creem-signature = HMAC-SHA256 hex of the RAW body. Events checkout.completed, subscription.paid, subscription.paused, subscription.expired, subscription.canceled, refund.created. Answer 2xx within 15 s. Register per store with that store's key (SDK webhooks.create returns the secret).
Local: creem listen --forward-to http://localhost:3000/api/webhooks/creem/<storeId>
Fees about 3.9% + $0.40.
</partner_facts>

<slices>
S0 spike (target 14:50) scripts/smoke-creem.ts: create two sandbox stores; create a split developer → platform; create PWYW and subscription products; create a checkout URL; list splits. Print ids and outcomes, never keys. Ask the human to pay with a test card and confirm a webhook arrives. Record real response shapes (redacted) as fixtures. Answer in your log: does an unclaimed sandbox allow a split?
S1 (target 15:00) src/commerce/creem-client.ts (interface + real + mock; injected fetch). Store onboarding route: developer only; validate isValidCommission and consent; create sandbox, split, webhook; encrypt secrets with src/core/crypto.ts (A1; until merged keep an interface); saveDeveloperStore. Split failure: store splitId null, return splitStatus "calculated". Safe to call twice.
S2 (target 15:10) Tiers + checkout: CommerceService (openBackerTier, openSubscriptionTiers: Premium only if developer is Pro, isSplitHealthy) and src/commerce/index.ts. Checkout route: price and product come from stored tiers, never from the client; metadata { userId, projectId, tier }; refuse Premium if developer not Pro; success URL /checkout/success. Pro checkout route in our store with metadata { developerId }.
S3 (target 15:15) Webhooks, both routes:
- read raw text, verify signature with timingSafeEqual, 401 on mismatch;
- claimEvent for idempotency; if processing throws, make sure a retry can reprocess (design claim/commit accordingly and test it);
- developer store: checkout.completed one-time → recordSale + grant backer (no expiry); subscription.paid → grant/extend tier until period end + recordSale; paused/expired → revoke now; canceled → revoke at period end; refund.created → reverse sale + revoke;
- trust only ids that match: the metadata project must belong to the developer who owns that storeId;
- amounts from the event, in cents. commissionCents = estimate of the split share (net of fees); label splitStatus "split" only when a split exists;
- platform store: subscription.paid → setDeveloperPlan pro; paused/expired → free; then open Premium tiers for that developer's released projects.
S4 (target 15:45) Split health check before research/release (pause if missing), discount code for backer goal (P2), customer portal link (P2).
</slices>

<acceptance>
Tests, with fixtures and a mock client: valid vs tampered signature; same event twice grants once; failed processing can be retried; Backer below minimum cannot be configured; commission 4 and 11 rejected; event for another developer's project ignored; refund removes access; Premium refused for a Free developer; no secret appears in any response body.
Live: smoke script passes where keys exist, else every item is logged UNVERIFIED.
</acceptance>

<parallel_plan>
Wave 1: builder A: creem-client + smoke script. builder B: onboarding route. tester: signature and event fixtures, failing tests.
Wave 2: builder A: tiers + checkout. builder B: webhook handlers. reviewer: money and access review before ship.
</parallel_plan>

<escalate>If CREEM rejects splits or the mentor says the model is not allowed, tell your human at once, keep Pro revenue, show commission as "pending approval", and log it for A2.</escalate>
<done>A test payment changes access on screen, Pro upgrade raises limits, our share is listed with an honest label.</done>
