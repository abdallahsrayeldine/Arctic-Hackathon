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
| `CREEM_PLATFORM_API_KEY`, `CREEM_PLATFORM_STORE_ID`, `CREEM_PLATFORM_WEBHOOK_SECRET` | Our own CREEM store for Pro |
| `NEXT_PUBLIC_FIXTURES=1` | Browser falls back to fixture data, with a "fixture data" badge, when an API route is missing or unreachable. Off by default |
| `NEXT_PUBLIC_DEMO_ORIGIN` | Origin the browser uses for free demo iframes; default `http://localhost:4001`. Must be set at build time to the same value as `DEMO_ORIGIN`; `next build` inlines it, so rebuild after changing either |

`NEXT_PUBLIC_*` values are inlined at build time: change them, then rebuild. For a recording, leave `NEXT_PUBLIC_FIXTURES` unset unless you deliberately want a fixture-backed take, and say so on screen.

## Webhooks

```
creem listen --forward-to http://localhost:3000/api/webhooks/creem/platform
creem listen --forward-to http://localhost:3000/api/webhooks/creem/<storeId>
```
One terminal per store; the store id appears on the developer dashboard after onboarding. UNVERIFIED until `scripts/smoke-creem.ts` has passed for real.

## Checks

- `npx tsx scripts/smoke-flow.ts` (app running, seeded): last verified run 13 PASS, 1 SKIP (CREEM needs a key), 0 FAIL against `npm run dev`.
- `scripts/smoke-keenable.ts`, `smoke-claude.ts`, `smoke-boat.ts`: run by hand where the key exists (verified by Agent 4 on its laptop).
- `scripts/smoke-creem.ts`: Agent 3, not on main when this was written.
- Reset: stop the app, delete `prisma/dev.db`, `npm run db:push && npm run db:seed`.

## Real, mocked or fixture, per screen

Legend: REAL = verified against a real partner or the real database; LOCAL = real app and database, mock partner (labelled in UI); FIXTURE = browser sample data when `NEXT_PUBLIC_FIXTURES=1` and the route is missing; UNVERIFIED = written but not run live.

| Screen | Data | Status |
|---|---|---|
| `/` home, create community | communities API, seeded database | LOCAL (database real, seed is demo data) |
| `/c/<id>` ideas, vote, new idea | ideas and vote API | LOCAL |
| Idea Radar (community page) | Keenable radar route | Route on main; live run UNVERIFIED; mock labelled without key |
| `/idea/<id>` Community Pulse | Keenable via Agent 4 | One real run verified (Snake x 2048, 4 sourced items); other ideas live UNVERIFIED; mock items labelled "mock data" without key |
| Developer Finder (idea page) | `/api/developers/search` | Route not built when this was written; FIXTURE or error. Planned, not built |
| Pro mention monitoring | Keenable Monitors | Planned (P2), not built |
| Adopt as project | projects API | LOCAL |
| `/developer/onboard` store and split | CREEM route (Agent 3) | Not on main when written: FIXTURE or error. Split "calculated, not yet split" unless real. UNVERIFIED |
| `/developer` store, plan, usage | `/api/me`, plan limits from `rules.ts` | LOCAL; Pro upgrade needs CREEM (UNVERIFIED) |
| `/developer` sales table | sales recorded by webhook | LOCAL structure; real rows only after a webhook; otherwise FIXTURE |
| Open Backer tier | `/api/projects/<id>/tiers` (Agent 3) | Not on main when written. UNVERIFIED |
| `/developer` releases, check, agent test | boat, Claude (Agent 4) | LOCAL with "[MOCK" text; boat and Claude individually verified; full pipeline live UNVERIFIED |
| `/p/<id>` goal, rewards, devlogs, follow | A1 routes | LOCAL (seed is demo data) |
| `/p/<id>` Backer payment, Beta Pass, Premium buttons | `/api/checkout` (Agent 3) | Not on main when written. UNVERIFIED |
| `/p/<id>` free browser demo | `demoReleaseId`, demo server | The frame needs a `demoReleaseId`, which the seed does not set. Fallback: open `http://localhost:4001/snake2048/` directly. Demo server itself runs locally and was tested with curl; iframe in a real browser UNVERIFIED. The frame always points at the local checked build `http://localhost:4001/snake2048/` (fixed, H-A2-003); iframe in a real browser UNVERIFIED for the app page, the game itself was loaded and played in a headless browser. |
| `/checkout/success` | polls the project | LOCAL logic; grants nothing from the URL |
| `/play/<releaseId>` | `/api/play` | LOCAL with mock sandbox (the mock play page embeds the local Snake x 2048 build); refusal for non-Premium verified over HTTP; hosted boat page in an iframe UNVERIFIED (partitioned cookie) |
| `/jams` | A1 jam routes | Routes verified; the `/jams` page now exists and the Nav link works (not yet re-checked in a browser) |
| `/feed` | A1 devlog feed routes | The `/feed` page now exists and the Nav link works (not yet re-checked in a browser) |

## Free demo games (separate origin)

`node scripts/demo-server.mjs` serves only allow-listed folders under `games/` (default `snake2048`, override with `DEMO_BUILDS`), GET and HEAD only, no cookies, on port 4001. The app embeds it as `<iframe sandbox="allow-scripts">`. Open `http://localhost:4001/snake2048/` directly to check it works.

## Before recording

See `docs/demo/video-script.md`, "Pre-recording checklist". Seed content is demo data; say so on camera.


## Recording build that was actually clicked through (headless browser, 3 Dec)
```
# Git Bash, repo root. Fixtures fill in ONLY for routes that are not on main yet (CREEM store, checkout, Pro, tiers).
npm run db:push && npm run db:seed
NEXT_PUBLIC_FIXTURES=1 MERGEYARD_MOCK=1 npm run build
NEXT_PUBLIC_FIXTURES=1 MERGEYARD_MOCK=1 npm start          # http://localhost:3000
node scripts/demo-server.mjs                                # second terminal, http://localhost:4001
```
Seen working in this setup: onboarding (consent, "calculated, not yet split", fixture badge), Back this project (fixture checkout page: "no real payment happened, access is not granted"), release create with labelled mock check and mock agent test, Community Pulse refresh as Dev (labelled mock, sources), game loads and reacts to keys.
Mixed state to expect: after the fixture store is created the real /api/me still says "no store" (the fixture is not saved). Say "fixture" out loud at that step, or run the CREEM routes for real once A3 has merged.
Before recording: stop any old servers on 3000, 4001 and delete prisma/dev.db then run db:push and db:seed again (each Pulse refresh as Dev uses one of the five monthly research runs).
