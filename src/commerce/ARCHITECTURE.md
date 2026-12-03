# A3 Commerce architecture (money boundary)

```
 Browser (A2 UI)
   |  POST /api/developers/store | developers/pro/checkout | checkout | projects/[id]/tiers
   v
 +-------------------- src/app/api (A3 routes) --------------------+
 | zod validate -> session/role check -> call CommerceService      |
 +-------------------------------+---------------------------------+
                                 |
                  +--------------v---------------+       +-----------------+
                  | src/commerce/index.ts        |<------| A4 (release)    |
                  | CommerceService:             | calls | openSubscription|
                  |  openBackerTier              |       | Tiers, isSplit- |
                  |  openSubscriptionTiers(Pro?) |       | Healthy         |
                  |  isSplitHealthy              |       +-----------------+
                  +------+----------------+------+
                         |                |
              +----------v------+   +-----v---------------------------+
              | creem-client.ts |   | CoreService (src/contracts/     |
              | iface+real+mock |   | core.ts) = ONLY data access     |
              | injected fetch  |   | saveDeveloperStore, recordSale, |
              +--------+--------+   | grant/revoke, claimEvent,       |
                       |            | setDeveloperPlan  (A1; fake.ts) |
                       |            +-----------------+---------------+
                       |  crypto.ts (A1) encrypts keys/secrets
                       v
              CREEM test-api.creem.io (x-api-key)
               /v1/sandboxes /products /splits /checkouts /webhooks

 PAYMENT FLOWS
 Dev onboarding : consent+commission(5-10) -> sandbox store -> split dev->platform -> webhook -> save (secrets encrypted)
                  split fails -> splitId null, splitStatus "calculated"
 Backer/Beta/Prem: client sends {projectId,tier} -> server picks price/product from stored tiers
                  -> POST /v1/checkouts (metadata userId,projectId,tier) -> CREEM -> /checkout/success
 Pro (our store) : /developers/pro/checkout, metadata {developerId}

 WEBHOOKS (raw body -> HMAC-SHA256 timingSafeEqual vs creem-signature; 401 on bad)
 CREEM --> /api/webhooks/creem/[storeId]   (developer store)
       --> /api/webhooks/creem/platform    (our store)
   claimEvent (idempotent; retry-safe on throw)
     |-- dev store: checkout.completed -> recordSale + grant backer
     |              subscription.paid -> grant/extend + recordSale
     |              paused/expired -> revoke now | canceled -> revoke at period end
     |              refund.created -> reverse sale + revoke
     |              (metadata project must belong to storeId's developer)
     '-- platform : subscription.paid -> plan=pro, open Premium tiers
                    paused/expired -> plan=free
   -> CoreService -> access visible in UI

 Local: creem listen --forward-to http://localhost:3000/api/webhooks/creem/<storeId>
 Tests: mock client + fixtures, no network. Live: scripts/smoke-creem.ts (else UNVERIFIED)
```
