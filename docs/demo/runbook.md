# Mergeyard runbook (key laptop, Windows, Git Bash)

Companion to `deploy/README.md` (Agent 1). Everything below runs inside this repository only.

## Run it

```
# Git Bash, repository root
npm install
cp .env.example .env.local      # do not overwrite an existing one
npm run db:push && npm run db:seed
npm run build && npm run start  # http://localhost:3000
node scripts/demo-server.mjs    # second terminal, http://localhost:4001
```

Production start refuses to run without `ENCRYPTION_KEY` (64 hex characters; generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and paste it into `.env.local` yourself). Stop the dev server before `npm run gate` or `npm run ship`: a running server locks the Prisma DLL on Windows.

Why build then start: dev mode compiles each route on first use (about 3 minutes for the first release call on Windows).

## Environment (in `.env.local`, never committed)

| Variable | Effect |
|---|---|
| `DATABASE_URL` | SQLite file, default `file:./dev.db` (`prisma/dev.db`) |
| `APP_URL`, `DEMO_ORIGIN` | App URL (`http://localhost:3000`) and demo server origin (`http://localhost:4001`) used by the server |
| `ENCRYPTION_KEY` | Encrypts stored store secrets; required for `npm run start` |
| `MERGEYARD_MOCK=1` | Forces mocks for Keenable, Claude and boat, visibly labelled |
| `KEENABLE_API_KEY`, `ANTHROPIC_API_KEY`, `BOAT_API_KEY` | Real research, agent tests, sandboxes; a missing key means that partner is mocked, never a crash |
| `CREEM_PLATFORM_STORE_ID` | Our own CREEM store. Needed for the commission to be created as a real split ("split by CREEM"); without it the store shows "calculated, not yet split" |
| `CREEM_PLATFORM_API_KEY` | Needs a `creem_test_` key. Needed for Pro checkout; without it `POST /api/developers/pro/checkout` returns 503 `platform_store_unavailable` |
| `CREEM_PLATFORM_WEBHOOK_SECRET` | Signing secret for our own store's webhook |
| `CREEM_LISTEN_WEBHOOK_SECRET` | The secret `creem listen` prints at startup; both webhook routes accept it (H-A3-002) |
| `NEXT_PUBLIC_FIXTURES=1` | Optional fallback only for non-money routes: the browser shows fixture data, with a "fixture data" badge, when such a route is unreachable. Not needed for the demo. The money routes (store, checkout, Pro, tiers) never use fixtures. Off by default |
| `NEXT_PUBLIC_DEMO_ORIGIN` | Origin the browser uses for free demo iframes; default `http://localhost:4001`. Must be set at build time to the same value as `DEMO_ORIGIN`; `next build` inlines it, so rebuild after changing either |

`NEXT_PUBLIC_*` values are inlined at build time: change them, then rebuild. For a recording, leave `NEXT_PUBLIC_FIXTURES` unset.

## Money modes

- No `MERGEYARD_MOCK` (real CREEM test mode): onboarding creates a real CREEM TEST-mode sandbox store (keyless). "Back this project" redirects to a real CREEM test checkout page ("This is a test checkout: no real payment is taken") with a pay-what-you-want "Choose your price" dialog (minimum EUR 3, default shown EUR 10). Seen working in a headless browser.
- `MERGEYARD_MOCK=1`: the server sends users to `/checkout/mock`, a labelled page that moves no money and grants nothing.
- The success URL from the server is `/checkout/success?projectId=..&tier=..` (and `?pro=1` for Pro). The page polls and never grants from the URL.
- Platform keys (`CREEM_PLATFORM_STORE_ID`, plus `CREEM_PLATFORM_API_KEY` as a `creem_test_` key for Pro) only exist on the key laptop. Without them: split "calculated, not yet split", Pro checkout 503 `platform_store_unavailable`. With them: "split by CREEM". UNVERIFIED by Agent 2: the split and Pro path with real platform keys.
- Wording from the mentor answers (relayed by a human, not in writing from CREEM): the commission is a real split; never say "donate"; a Backer before the first release is a thank-you for joining the project's community; Pro is a subscription for beta and early-access builds and sandbox testing.

## Webhooks

Access after payment arrives only through the signed CREEM webhook. CREEM rejects a localhost webhook URL (hurdle H-A3-002), so webhooks are forwarded by `creem listen`:

```
creem listen --forward-to http://localhost:3000/api/webhooks/creem/<storeId>
creem listen --forward-to http://localhost:3000/api/webhooks/creem/platform   # only with platform keys, for Pro
```
Copy the secret `creem listen` prints into `CREEM_LISTEN_WEBHOOK_SECRET` in `.env.local` yourself (never show it on screen), then restart the app. One terminal per store; the store id appears on the developer dashboard after onboarding. Live webhook delivery is UNVERIFIED (Agent 3 log): the handlers are tested with fixtures only.

## Checks

- `npx tsx scripts/smoke-flow.ts` (app running, seeded): last verified run 13 PASS, 1 SKIP (CREEM needs a key), 0 FAIL against `npm run dev`.
- `scripts/smoke-keenable.ts`, `smoke-claude.ts`, `smoke-boat.ts`: run by hand where the key exists (verified by Agent 4 on its laptop).
- `scripts/smoke-creem.ts`: Agent 3 reports 11 of 12 PASS on the CREEM test API (stores, pay-what-you-want and monthly products, split, checkout URL, split delete). Not run by Agent 2. Live webhook delivery is not covered.
- Optional Premium fallback: after `npm run db:seed`, `npm run db:seed:fallback` gives Sam a Premium entitlement on `p_snake2048`, releases `rel_seed_beta` and `rel_seed_stable`, and sets `demoReleaseId`. It writes no sale: say "seeded, no real payment" out loud.
- Reset: stop the app, delete `prisma/dev.db`, `npm run db:push && npm run db:seed`.

## Real, mocked or fixture, per screen

Legend: REAL = verified against a real partner or the real database; LOCAL = real app and database, mock partner (labelled in UI); FIXTURE = browser sample data when `NEXT_PUBLIC_FIXTURES=1` and a non-money route is unreachable (never used for money routes); UNVERIFIED = written but not run live.

| Screen | Data | Status |
|---|---|---|
| `/` home, create community | communities API, seeded database | LOCAL (database real, seed is demo data) |
| `/c/<id>` ideas, vote, new idea | ideas and vote API | LOCAL |
| Idea Radar (community page) | Keenable radar route | Route on main; live run UNVERIFIED; mock labelled without key |
| `/idea/<id>` Community Pulse | Keenable via Agent 4 | One real run verified (Snake x 2048, 4 sourced items); other ideas live UNVERIFIED; mock items labelled "mock data" without key |
| Developer Finder (idea page) | `/api/developers/search` | No route on main; FIXTURE or error. Planned, not built |
| Pro mention monitoring | Keenable Monitors | Planned (P2), not built |
| Adopt as project | projects API | LOCAL |
| `/developer/onboard` store and split | `POST /api/developers/store` (Agent 3, real route) | REAL CREEM test-mode sandbox store, keyless (seen in a headless browser). Split "split by CREEM" only with `CREEM_PLATFORM_STORE_ID`; otherwise "calculated, not yet split". Split with real platform keys UNVERIFIED. `MERGEYARD_MOCK=1`: mock store, labelled |
| `/developer` store, plan, usage | `/api/me`, plan limits from `rules.ts` | LOCAL, reads the saved store |
| Pro upgrade | `POST /api/developers/pro/checkout` (Agent 3) | Needs `CREEM_PLATFORM_API_KEY` (`creem_test_`); without it 503 `platform_store_unavailable` shown as a message. With keys UNVERIFIED. Plan changes only on the platform webhook |
| `/developer` sales table | sales recorded by webhook | LOCAL structure; real rows only after a webhook arrives via `creem listen` (live delivery UNVERIFIED); otherwise empty |
| Open Backer tier | `POST /api/projects/<id>/tiers` (Agent 3, real route) | Real route on main |
| `/developer` releases, check, agent test | boat, Claude (Agent 4) | Without keys: LOCAL with "[MOCK" text. Per Agent 4's log, one real release check passed live (clone, secret scan, npm audit, via scratch script); the live agent test did NOT work (no report in 8 minutes), so do not show a real agent-test report |
| `/p/<id>` goal, rewards, devlogs, follow | A1 routes | LOCAL (seed is demo data) |
| `/p/<id>` Backer payment, Beta Pass, Premium buttons | `POST /api/checkout` (Agent 3, real route) | Backer redirects to a real CREEM test checkout where the visitor chooses the price (min EUR 3, default shown EUR 10); there is no amount field in our UI. Seen working in a headless browser up to the CREEM page; completing a payment and the webhook grant UNVERIFIED. `MERGEYARD_MOCK=1`: `/checkout/mock`, no money moves, nothing granted |
| `/p/<id>` free browser demo | `demoReleaseId`, demo server | The frame needs a `demoReleaseId`, which the seed does not set. Fallback: open `http://localhost:4001/snake2048/` directly. Demo server itself runs locally and was tested with curl; iframe in a real browser UNVERIFIED. The frame always points at the local checked build `http://localhost:4001/snake2048/` (fixed, H-A2-003); iframe in a real browser UNVERIFIED for the app page, the game itself was loaded and played in a headless browser. |
| `/checkout/success?projectId=..&tier=..` (`?pro=1` for Pro) | polls the project | LOCAL logic; grants nothing from the URL, access appears only after the signed webhook |
| `/play/<releaseId>` | `/api/play` | Needs Premium entitlement: a real Premium checkout plus webhook, or `npm run db:seed:fallback` ("seeded, no real payment"). LOCAL with mock sandbox (the mock play page embeds the local Snake x 2048 build); refusal for non-Premium verified over HTTP; hosted boat page in an iframe UNVERIFIED (partitioned cookie) |
| `/jams` | A1 jam routes | Routes verified; the `/jams` page now exists and the Nav link works (not yet re-checked in a browser) |
| `/feed` | A1 devlog feed routes | The `/feed` page now exists and the Nav link works (not yet re-checked in a browser) |

## Free demo games (separate origin)

`node scripts/demo-server.mjs` serves only allow-listed folders under `games/` (default `snake2048`, override with `DEMO_BUILDS`), GET and HEAD only, no cookies, on port 4001. The app embeds it as `<iframe sandbox="allow-scripts">`. Open `http://localhost:4001/snake2048/` directly to check it works.

## Before recording

See `docs/demo/video-script.md`, "Pre-recording checklist". Seed content is demo data; say so on camera.


## Recording builds (headless browser, 3 Dec)

Real CREEM test mode (the take to record on the key laptop; money routes are real, no fixtures):
```
# Git Bash, repo root. Leave MERGEYARD_MOCK unset; keys only for the partners you hold.
npm run db:push && npm run db:seed
npm run build
npm start                                                   # http://localhost:3000
node scripts/demo-server.mjs                                # second terminal, http://localhost:4001
creem listen --forward-to http://localhost:3000/api/webhooks/creem/<storeId>   # third terminal, after onboarding
```
Seen working in a headless browser: onboarding creates a real CREEM test-mode sandbox store (keyless), and "Back this project" redirects to the real CREEM test checkout with the "Choose your price" dialog. Not seen: completing a payment, the webhook granting access, the split and Pro with real platform keys (all UNVERIFIED).

Fully mocked take (no partner calls, every money step labelled):
```
MERGEYARD_MOCK=1 npm run build
MERGEYARD_MOCK=1 npm start
```
Seen working: onboarding (consent, "calculated, not yet split"), Back this project sends the browser to `/checkout/mock` ("no real payment happened, access is not granted"), release create with labelled mock check and mock agent test, Community Pulse refresh as Dev (labelled mock, sources), game loads and reacts to keys.

`NEXT_PUBLIC_FIXTURES=1` is an optional fallback for non-money routes only; do not rely on it.

Before recording: stop any old servers on 3000, 4001 and delete prisma/dev.db then run db:push and db:seed again (each Pulse refresh as Dev uses one of the five monthly research runs). If you will not complete a real Premium checkout, run `npm run db:seed:fallback` after `db:seed` and say "seeded, no real payment" at the Premium step.
