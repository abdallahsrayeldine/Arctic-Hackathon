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
| `NEXT_PUBLIC_DEMO_ORIGIN` | Origin the browser uses for free demo iframes; default `http://localhost:4001`. Must be set at build time to the same value as `DEMO_ORIGIN`; `next build` inlines it, so rebuild after changing either |

There is no fixture or static-fallback mode any more (`src/web/fixtures.ts` and `NEXT_PUBLIC_FIXTURES` are deleted). Every button calls a real API route; if a route is missing or fails, the screen shows the server's real error.

`NEXT_PUBLIC_*` values are inlined at build time: change them, then rebuild.

## Money modes

- No `MERGEYARD_MOCK` (real CREEM test mode): onboarding creates a real CREEM TEST-mode sandbox store (keyless). "Back this project" redirects to a real CREEM test checkout page ("This is a test checkout: no real payment is taken") with a pay-what-you-want "Choose your price" dialog (minimum EUR 3, default shown EUR 10). Seen working in a headless browser. The typed amount is sent as `amountCents` and passed to CREEM as the custom price (A3 code; live check pending, UNVERIFIED).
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
Copy the secret `creem listen` prints into `CREEM_LISTEN_WEBHOOK_SECRET` in `.env.local` yourself (never show it on screen), then restart the app. One terminal per store; the store id appears on the developer dashboard after onboarding. Live webhook delivery is UNVERIFIED (Agent 3 log): the handlers are tested against recorded payloads only.

## Checks

- `npx tsx scripts/smoke-flow.ts` (app running, seeded): last verified run 13 PASS, 1 SKIP (CREEM needs a key), 0 FAIL against `npm run dev`.
- `scripts/smoke-keenable.ts`, `smoke-claude.ts`, `smoke-boat.ts`: run by hand where the key exists (verified by Agent 4 on its laptop).
- `scripts/smoke-creem.ts`: Agent 3 reports 11 of 12 PASS on the CREEM test API (stores, pay-what-you-want and monthly products, split, checkout URL, split delete). Not run by Agent 2. Live webhook delivery is not covered.
- Optional Premium fallback: after `npm run db:seed`, `npm run db:seed:fallback` gives Sam a Premium entitlement on `p_snake2048`, releases `rel_seed_beta` and `rel_seed_stable`, and sets `demoReleaseId`. It writes no sale: say "seeded, no real payment" out loud.
- Reset: stop the app, delete `prisma/dev.db`, `npm run db:push && npm run db:seed`.

## Real, mocked or dependent on another route, per screen

Verified on 3 Dec in a headless browser against `npm run build && npm start` in real mode (no `MERGEYARD_MOCK`), on a copy of the seeded database plus `npm run db:seed:fallback`. This laptop has no Keenable, boat or Claude key and `CREEM_PLATFORM_STORE_ID` is empty.

Legend: REAL = the real route and real database, or a real partner call; REAL, LABELLED MOCK = real route, but the partner has no key on this laptop, so the result is labelled mock in the UI; NEEDS A1 ROUTE = the UI calls a route that is not on main yet and shows the server's real 404; UNVERIFIED = written but not run live.

### Release list: no extra route

The developer release list, the "Play beta" link and the free demo frame come from `ProjectView.releases` (published releases, newest first, from `GET /api/projects/[id]`). There is no `GET /api/projects/[id]/releases` route and none will exist. Type-checked and unit-tested, not re-run in a browser.

### Known dependency: the report route

The Report button calls `POST /api/projects/[id]/report`, which Agent 1 was asked to add and which was NOT on main when this was written. Until it is on main a click shows the server's real 404; nothing is stored locally and nothing is faked, so reporting is not a working safeguard yet (UNVERIFIED as a control). After pulling main, check:

```
ls src/app/api/projects/[id]
```

You should see `report` next to `devlogs`, `follow`, `goal`, `rewards` and `tiers`. If it is missing, the report button errors; everything else still works.

| Screen | Data | Status |
|---|---|---|
| Persona switcher | `GET /api/session?list=1`, `POST /api/session` | REAL. The 11 seeded "Voter N" accounts are hidden; the dropdown shows Dev, Sam, Mia |
| `/` home, create community | communities API, seeded database | REAL (seed is demo data). Verified in a headless browser |
| `/c/<id>` ideas, vote, comment, new idea | ideas, vote, comments API | REAL. Verified in a headless browser |
| Idea Radar (community page) | Keenable radar route (Agent 4) | REAL route, LABELLED MOCK (no Keenable key here). Only developers see "Run Idea Radar" (the API answers 403 to others); others see "Developers run research; you see the latest result." Live Keenable run UNVERIFIED |
| `/idea/<id>` Community Pulse | Keenable via Agent 4 | REAL route. Only developers see "Refresh research"; everyone sees the latest result, or "no run yet". Refresh was clicked (as Dev); after 5 runs it returned the server's quota message, shown as is. One real Keenable run (Snake x 2048, 4 sourced items) was verified earlier by Agent 4; without a key the items are labelled "mock data" |
| Developer Finder | `/api/developers/search` does not exist | REMOVED from the UI. P1 not built |
| Pro mention monitoring | Keenable Monitors | Planned (P2), not built |
| Adopt as project | projects API | REAL |
| `/developer/onboard` store and split | `POST /api/developers/store` (Agent 3, real route) | REAL: real CREEM test-mode store created from the UI (verified in a headless browser). Split read "calculated, not yet split" because `CREEM_PLATFORM_STORE_ID` is empty on this laptop; with it the label would be "split by CREEM" (UNVERIFIED with real platform keys). `MERGEYARD_MOCK=1`: mock store, labelled |
| `/developer` store, plan, usage | `/api/me`, plan limits from `rules.ts` | REAL, reads the saved store |
| Pro upgrade | `POST /api/developers/pro/checkout` (Agent 3) | Not verified: needs `CREEM_PLATFORM_API_KEY` (`creem_test_`); without it the route answers 503 `platform_store_unavailable`, shown as is. With keys UNVERIFIED. Plan changes only on the platform webhook |
| `/developer` sales table | sales recorded by webhook | Real rows only after a webhook arrives via `creem listen`. Webhook delivery and access after payment: UNVERIFIED; otherwise the table is empty |
| Open Backer tier, Beta Pass opening on first release | `POST /api/projects/<id>/tiers` and the release flow (Agent 3) | REAL: real CREEM test products were created (Backer EUR 3 minimum, Beta EUR 8); verified in a headless browser |
| `/developer` goal, reward, devlog editors | A1 routes | REAL. Verified in a headless browser |
| `/developer` create release, check, agent test | boat, Claude (Agent 4) | Create release worked and the check passed, but it is a LABELLED MOCK check (no boat or Claude key here, text starts with "[MOCK"). Per Agent 4's log one real release check passed live earlier (clone, secret scan, npm audit, scratch script); the live agent test did NOT work (no report in 8 minutes), so do not show a real agent-test report. Real boat/Claude/Keenable calls need the key holder to run them |
| `/developer` release list | `ProjectView.releases` (`GET /api/projects/[id]`) | REAL route, no extra route needed; not re-run in a browser after the change |
| `/p/<id>` goal, rewards, devlogs, follow | A1 routes | REAL (seed is demo data). Follow verified in a headless browser |
| `/p/<id>` "Play beta" link | `ProjectView.releases` (`GET /api/projects/[id]`) | REAL route, no extra route needed; not re-run in a browser after the change. `/play/<releaseId>` (fallback seed: `rel_seed_beta`) can still be opened directly |
| `/p/<id>` report button | `POST /api/projects/[id]/report` (Agent 1, requested) | NEEDS A1 ROUTE: the click shows the server's 404 until it is on main. Nothing is recorded locally, so it is not a working safeguard yet |
| `/p/<id>` Backer payment, Beta Pass, Premium buttons | `POST /api/checkout` (Agent 3, real route) | REAL up to the CREEM page: the supporter checkout redirected to the real CREEM test checkout with the "Choose your price" pay-what-you-want dialog (min EUR 3), seen before the amount field existed. Our project page now has an amount field (min EUR 3); it is sent as `amountCents` and Agent 3's code passes it to CREEM as the custom price (`customPriceCents`); a live check that CREEM charges exactly that amount is pending (UNVERIFIED). Completing a payment and the webhook grant: UNVERIFIED. `MERGEYARD_MOCK=1`: `/checkout/mock`, no money moves, nothing granted |
| `/p/<id>` free browser demo | `demoReleaseId`, demo server | The frame needs a `demoReleaseId`, which only `npm run db:seed:fallback` sets. Whenever the project has a `demoReleaseId` the frame points at the local checked build `http://localhost:4001/snake2048/`, not at the release id (Agent 1 issue #18 item 1; H-A2-003). Demo server runs locally and was tested with curl; the game was loaded and played in a headless browser; the iframe on the app page is UNVERIFIED in a real browser. Fallback: open `http://localhost:4001/snake2048/` directly |
| `/checkout/success?projectId=..&tier=..` (`?pro=1` for Pro) | polls the project | Logic only; grants nothing from the URL, access appears only after the signed webhook (UNVERIFIED end to end) |
| `/play/<releaseId>` | `/api/play` | Verified for Sam with the fallback seed: kind mock, shown with a "mock sandbox" label embedding the local Snake x 2048 build. Needs a Premium entitlement: a real Premium checkout plus webhook (UNVERIFIED), or `npm run db:seed:fallback` ("seeded, no real payment"). Refusal for non-Premium verified over HTTP. Real boat sandbox page in the iframe: UNVERIFIED (partitioned cookie) |
| `/jams` | A1 jam routes | REAL: a jam entry and a jam vote were done in a headless browser. A repeat vote (409 `already_voted`) shows the entry as "Voted", not as an error |
| `/feed` | A1 devlog feed routes | Page exists and the Nav link works; not re-checked in a browser |

## Free demo games (separate origin)

`node scripts/demo-server.mjs` serves only allow-listed folders under `games/` (default `snake2048`, override with `DEMO_BUILDS`), GET and HEAD only, no cookies, on port 4001. The app embeds it as `<iframe sandbox="allow-scripts">`. Open `http://localhost:4001/snake2048/` directly to check it works.

## Before recording

See `docs/demo/video-script.md`, "Pre-recording checklist". Seed content is demo data; say so on camera.


## Recording builds (headless browser, 3 Dec)

Real CREEM test mode (the take to record on the key laptop; every route is real):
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

Not verified on any laptop yet: webhook delivery and access after payment, the split with real platform keys, Pro checkout (503 without a platform key), real Keenable, boat and Claude calls (the key holder must run them), and the iframe of a hosted boat page.

Before recording: stop any old servers on 3000, 4001 and delete prisma/dev.db then run db:push and db:seed again (each Pulse refresh as Dev uses one of the five monthly research runs). If you will not complete a real Premium checkout, run `npm run db:seed:fallback` after `db:seed` and say "seeded, no real payment" at the Premium step.
