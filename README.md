# Mergeyard

Communities decide what to merge, port or revive. Developers build it, supporters fund it, and Premium supporters play the beta in a sandbox.

Built at NS27 Arctic Express, 3 Dec 2026. Hackathon prototype: prices are proposals and seed content (users, votes, the Snake x 2048 idea, the Merge Jam) is demo data.

Pitch site: TBD | Demo video (YouTube): TBD

## What it is

- Any member creates a community (free). Members post ideas, vote and comment.
- Community Pulse (Keenable web research) lists what people like, dislike and ask for, every item with a source link. Idea Radar checks for similar projects and says "similar found" or "no close match found".
- A developer joins free, picks a 5-10% commission, consents, and gets their own CREEM store. The commission is a real CREEM revenue split on every sale in that store.
- Supporters join a project's community as Backers (pay what you want, from EUR 3: the amount is typed on the project page and sent as `amountCents`) or subscribe (Beta Pass EUR 8/month, Premium EUR 15/month). Every payment buys something; there is no donate button. A Backer before the first release is a thank-you for joining the project's community.
- Releases are checked in an isolated boat sandbox and tested by a Claude agent; a failed check blocks publishing. Premium supporters play the beta in the sandbox.
- Mergeyard earns from Pro (EUR 29/month, a subscription for beta and early-access builds and sandbox testing: unlimited projects, higher limits, the Premium tier) and the chosen commission.

## Screenshots

Taken at 1280x720 against the seeded database, in mock mode (no partner keys), before the UI was switched to the real CREEM routes and before the fixture mechanism was deleted, so some screens may differ slightly from the current UI. Seed content is demo data.

| | |
|---|---|
| ![Home](public/screenshots/home.png) | ![Community](public/screenshots/community.png) |
| ![Idea with Community Pulse panel](public/screenshots/idea.png) | ![Project](public/screenshots/project.png) |
| ![Store onboarding](public/screenshots/onboard.png) | ![Developer dashboard](public/screenshots/developer.png) |

The Community Pulse panel shows sourced results only after a developer runs the research (Keenable key, or labelled mock data). The seeded idea starts with no research ("no run yet"). Only developers see the "Refresh research" and "Run Idea Radar" buttons; other members see "Developers run research; you see the latest result."

## Quick start

Windows: run npm from Git Bash. Node 22+.

```
npm install
cp .env.example .env.local            # keys optional: missing keys give labelled mocks
npm run db:push && npm run db:seed
npm run build && npm run start        # http://localhost:3000
node scripts/demo-server.mjs          # free demo games, http://localhost:4001
```

Every button in the UI calls a real API route; there is no sample-data or fixture mode. If a route is missing or fails, the screen shows the server's real error.

The release list, the "Play beta" link and the free demo frame come from `ProjectView.releases` (published releases, newest first; `GET /api/projects/[id]`), so no extra route is needed.

Known dependency: the Report button calls `POST /api/projects/[id]/report`, which Agent 1 was asked to add and which was not on main when this was written. Until it is on main, a click shows the server's real 404 error; nothing is recorded, so reporting is not a working safeguard yet. After pulling main check `ls src/app/api/projects/[id]` for `report`.

For development use `npm run dev`. Run the checks with `npm run gate`. Details, environment variables and a per-screen table of what is real or mocked: `docs/demo/runbook.md` and `deploy/README.md`.

Money routes are real. Without `MERGEYARD_MOCK`, onboarding creates a real CREEM test-mode sandbox store (no key needed) and "Back this project" opens a real CREEM test checkout ("This is a test checkout: no real payment is taken") with a pay-what-you-want "Choose your price" dialog. The amount typed in our UI is sent as `amountCents` (min EUR 3) and Agent 3's code passes it to CREEM as the custom price (`customPriceCents`); a live check that CREEM charges that exact amount is pending (UNVERIFIED). With `MERGEYARD_MOCK=1` the server sends users to `/checkout/mock`, a labelled page that moves no money and grants nothing.

Access after payment arrives only through the signed CREEM webhook. CREEM rejects a localhost webhook URL (hurdle H-A3-002), so on the key laptop run `creem listen --forward-to http://localhost:3000/api/webhooks/creem/<storeId>` and put the secret it prints into `CREEM_LISTEN_WEBHOOK_SECRET` in `.env.local`. There is no public deploy of the app.

The revenue split needs `CREEM_PLATFORM_STORE_ID` in `.env.local`; Pro checkout also needs `CREEM_PLATFORM_API_KEY` (a `creem_test_` key). Without them the split reads "calculated, not yet split" and Pro checkout answers 503 `platform_store_unavailable`. With them the store reads "split by CREEM".

## Architecture

One Next.js 15 (App Router) and TypeScript app with Tailwind 4, Prisma 6 on SQLite, zod and vitest. Four agents built it in parallel, each owning a layer: Agent 1 Core (data, domain, platform: `prisma/`, `src/core/`), Agent 2 Web (screens, components, the demo game and the submission material), Agent 3 Commerce (the CREEM money boundary: `src/commerce/`), Agent 4 Intelligence and execution (Keenable, Claude and boat: `src/intel/`, `src/sandbox/`). Dependencies point inward: web, then the HTTP API, then services, then `CoreService`. Partner SDKs and fetch calls live only in their owner's folder behind an interface with a mock. Shared contracts are in `src/contracts/`; the plan is `docs/BASE_PLAN.md`; logs and hurdles are in `docs/log/` and `docs/hurdles/`.

## Partners and honest status

| Partner | Used for | Status |
|---|---|---|
| Keenable | Community Pulse, Idea Radar | Search and one real Community Pulse (Snake x 2048, 4 sourced items) verified live; Radar live run UNVERIFIED. Without a key (the case on the laptop used for the 3 Dec browser check) Pulse and Radar show items labelled mock. Developer Finder (P1) was removed from the UI because its route does not exist; mention monitoring: planned, not built |
| CREEM | Developer stores, pay-what-you-want and subscription checkout, webhooks, commission split, Pro | REAL on a test-mode sandbox store (keyless): `smoke-creem` 11 of 12 checks passed per Agent 3's log (stores, pay-what-you-want and monthly products, split, checkout URL, split delete), and on 3 Dec the UI was seen creating a real CREEM test-mode store, opening the real test products (Backer EUR 3 minimum, Beta Pass EUR 8) and redirecting a supporter to the real CREEM test checkout in a headless browser. UNVERIFIED: live webhook delivery (handler tests use recorded payloads from docs and one redacted real capture), the split and Pro checkout with real platform keys (`CREEM_PLATFORM_STORE_ID`, `CREEM_PLATFORM_API_KEY`). No platform keys: split shows "calculated, not yet split", Pro answers 503. Mock mode sends users to a labelled `/checkout/mock` page |
| boat | Isolated sandboxes for release checks and Premium play | Create, setup, prompt and stop verified live by smoke script, and one real release check passed (clone, secret scan, npm audit) by a scratch script. The iframe in a real browser and play UNVERIFIED. Mock sandbox serves the local demo build, labelled |
| Claude | Agent test reports and summaries | JSON output verified live by smoke script. The live agent test did NOT work in the boat sandbox (no report appeared in 8 minutes; cause unknown), so reports are labelled "[MOCK" and no real agent-test report is claimed |

The Premium sandbox demo needs a Premium entitlement: a real Premium checkout plus its webhook, or the optional `npm run db:seed:fallback` (run after `db:seed`), which gives Sam Premium and seeded releases without any payment and must be described as "seeded, no real payment". Commission, Backer framing and Pro wording follow answers relayed by a human from CREEM mentors, not confirmed in writing by CREEM.

Mergeyard says "checked", not "secure". Releases need the developer's right to share code and assets: a required checkbox at publish and a Report button on the project page. The Report button calls `POST /api/projects/[id]/report`; until that route is on main the click shows the server's 404 and nothing is recorded, so reporting is not yet a working safeguard (UNVERIFIED). There is no automated licence checker (team decision).

## Verified on 3 Dec

In a headless browser against `npm run build && npm start` in real mode (no `MERGEYARD_MOCK`), on a copy of the seeded database plus `npm run db:seed:fallback`, on a laptop with no Keenable, boat or Claude key: community, idea, comment, vote and new idea; Idea Radar (labelled mock data); Community Pulse refresh (real route, returned the server's quota message after 5 runs); developer goal, reward and devlog editors; release creation (the check passed, as a labelled mock check); real CREEM test-mode store creation (split "calculated, not yet split" because `CREEM_PLATFORM_STORE_ID` is empty there); Open Backer tier and Beta Pass opening on the first release (real CREEM test products); supporter checkout redirect to the real CREEM test checkout ("Choose your price", minimum EUR 3); follow; jam entry and vote; the play page for Sam with the fallback seed (kind mock, a "mock sandbox" label embedding the local Snake x 2048 build). The persona dropdown lists users from `GET /api/session?list=1` with the seeded "Voter N" accounts hidden (Dev, Sam, Mia).

NOT verified: webhook delivery and access after payment, the split with real platform keys, Pro checkout (503 without a platform key), real Keenable, boat and Claude calls (the key holder must run them), the iframe of a hosted boat page, the report button (it needs the Agent 1 report route above), and that the typed pay-what-you-want amount becomes the CREEM charge. The release list, "Play beta" link and free demo frame now read `ProjectView.releases`; this change was type-checked and unit-tested but not re-run in a browser.

## Credits

- `games/snake2048/`: original work written for this hackathon, no third-party code or assets. See `games/snake2048/CREDITS.md`.
- Keenable, CREEM, boat and Claude (Anthropic) provide the partner services listed above.

## Licence

TBD (to be chosen before submission; the demo game's author grants an MIT-style licence, see its CREDITS.md).
