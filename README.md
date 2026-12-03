# Mergeyard

Communities decide what to merge, port or revive. Developers build it, supporters fund it, and Premium supporters play the beta in a sandbox.

Built at NS27 Arctic Express, 3 Dec 2026. Hackathon prototype: prices are proposals and seed content (users, votes, the Snake x 2048 idea, the Merge Jam) is demo data.

Pitch site: TBD | Demo video (YouTube): TBD

## What it is

- Any member creates a community (free). Members post ideas, vote and comment.
- Community Pulse (Keenable web research) lists what people like, dislike and ask for, every item with a source link. Idea Radar checks for similar projects and says "similar found" or "no close match found".
- A developer joins free, picks a 5-10% commission, consents, and gets their own CREEM store. The commission is a real CREEM revenue split on every sale in that store.
- Supporters join a project's community as Backers (pay what you want, from EUR 3, chosen on the CREEM checkout page) or subscribe (Beta Pass EUR 8/month, Premium EUR 15/month). Every payment buys something; there is no donate button. A Backer before the first release is a thank-you for joining the project's community.
- Releases are checked in an isolated boat sandbox and tested by a Claude agent; a failed check blocks publishing. Premium supporters play the beta in the sandbox.
- Mergeyard earns from Pro (EUR 29/month, a subscription for beta and early-access builds and sandbox testing: unlimited projects, higher limits, the Premium tier) and the chosen commission.

## Screenshots

Taken at 1280x720 against the seeded database, in mock mode (no partner keys); the store and checkout screens were captured before the CREEM routes were wired in. Seed content is demo data.

| | |
|---|---|
| ![Home](public/screenshots/home.png) | ![Community](public/screenshots/community.png) |
| ![Idea with Community Pulse panel](public/screenshots/idea.png) | ![Project](public/screenshots/project.png) |
| ![Store onboarding](public/screenshots/onboard.png) | ![Developer dashboard](public/screenshots/developer.png) |

The Community Pulse panel shows sourced results only after a developer runs the research (Keenable key, or labelled mock data). The seeded idea starts with no research.

## Quick start

Windows: run npm from Git Bash. Node 22+.

```
npm install
cp .env.example .env.local            # keys optional: missing keys give labelled mocks
npm run db:push && npm run db:seed
npm run build && npm run start        # http://localhost:3000
node scripts/demo-server.mjs          # free demo games, http://localhost:4001
```

For development use `npm run dev`. Run the checks with `npm run gate`. Details, environment variables and a per-screen table of what is real or mocked: `docs/demo/runbook.md` and `deploy/README.md`.

Money routes are real. Without `MERGEYARD_MOCK`, onboarding creates a real CREEM test-mode sandbox store (no key needed) and "Back this project" opens a real CREEM test checkout ("This is a test checkout: no real payment is taken") with a pay-what-you-want "Choose your price" dialog. With `MERGEYARD_MOCK=1` the server sends users to `/checkout/mock`, a labelled page that moves no money and grants nothing.

Access after payment arrives only through the signed CREEM webhook. CREEM rejects a localhost webhook URL (hurdle H-A3-002), so on the key laptop run `creem listen --forward-to http://localhost:3000/api/webhooks/creem/<storeId>` and put the secret it prints into `CREEM_LISTEN_WEBHOOK_SECRET` in `.env.local`. There is no public deploy of the app.

The revenue split needs `CREEM_PLATFORM_STORE_ID` in `.env.local`; Pro checkout also needs `CREEM_PLATFORM_API_KEY` (a `creem_test_` key). Without them the split reads "calculated, not yet split" and Pro checkout answers 503 `platform_store_unavailable`. With them the store reads "split by CREEM".

## Architecture

One Next.js 15 (App Router) and TypeScript app with Tailwind 4, Prisma 6 on SQLite, zod and vitest. Four agents built it in parallel, each owning a layer: Agent 1 Core (data, domain, platform: `prisma/`, `src/core/`), Agent 2 Web (screens, components, the demo game and the submission material), Agent 3 Commerce (the CREEM money boundary: `src/commerce/`), Agent 4 Intelligence and execution (Keenable, Claude and boat: `src/intel/`, `src/sandbox/`). Dependencies point inward: web, then the HTTP API, then services, then `CoreService`. Partner SDKs and fetch calls live only in their owner's folder behind an interface with a mock. Shared contracts are in `src/contracts/`; the plan is `docs/BASE_PLAN.md`; logs and hurdles are in `docs/log/` and `docs/hurdles/`.

## Partners and honest status

| Partner | Used for | Status |
|---|---|---|
| Keenable | Community Pulse, Idea Radar | Search and one real Community Pulse (Snake x 2048, 4 sourced items) verified live; Radar live run UNVERIFIED. Mock items, labelled, without a key. Developer Finder and mention monitoring: planned, not built |
| CREEM | Developer stores, pay-what-you-want and subscription checkout, webhooks, commission split, Pro | REAL on a test-mode sandbox store (keyless): `smoke-creem` 11 of 12 checks passed per Agent 3's log (stores, pay-what-you-want and monthly products, split, checkout URL, split delete), and the UI was seen opening the real CREEM test checkout in a headless browser. UNVERIFIED: live webhook delivery (payload fixtures come from docs and one redacted real capture), the split and Pro checkout with real platform keys (`CREEM_PLATFORM_STORE_ID`, `CREEM_PLATFORM_API_KEY`). No platform keys: split shows "calculated, not yet split", Pro answers 503. Mock mode sends users to a labelled `/checkout/mock` page |
| boat | Isolated sandboxes for release checks and Premium play | Create, setup, prompt and stop verified live by smoke script, and one real release check passed (clone, secret scan, npm audit) by a scratch script. The iframe in a real browser and play UNVERIFIED. Mock sandbox serves the local demo build, labelled |
| Claude | Agent test reports and summaries | JSON output verified live by smoke script. The live agent test did NOT work in the boat sandbox (no report appeared in 8 minutes; cause unknown), so reports are labelled "[MOCK" and no real agent-test report is claimed |

The Premium sandbox demo needs a Premium entitlement: a real Premium checkout plus its webhook, or the optional `npm run db:seed:fallback` (run after `db:seed`), which gives Sam Premium and seeded releases without any payment and must be described as "seeded, no real payment". Commission, Backer framing and Pro wording follow answers relayed by a human from CREEM mentors, not confirmed in writing by CREEM.

Mergeyard says "checked", not "secure". Releases need the developer's right to share code and assets: a required checkbox at publish and a report button. There is no automated licence checker (team decision).

## Credits

- `games/snake2048/`: original work written for this hackathon, no third-party code or assets. See `games/snake2048/CREDITS.md`.
- Keenable, CREEM, boat and Claude (Anthropic) provide the partner services listed above.

## Licence

TBD (to be chosen before submission; the demo game's author grants an MIT-style licence, see its CREDITS.md).
