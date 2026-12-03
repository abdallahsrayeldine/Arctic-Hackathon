# Mergeyard

Communities decide what to merge, port or revive. Developers build it, supporters fund it, and Premium supporters play the beta in a sandbox.

Built at NS27 Arctic Express, 3 Dec 2026. Hackathon prototype: prices are proposals and seed content (users, votes, the Snake x 2048 idea, the Merge Jam) is demo data.

Pitch site: TBD | Demo video (YouTube): TBD

## What it is

- Any member creates a community (free). Members post ideas, vote and comment.
- Community Pulse (Keenable web research) lists what people like, dislike and ask for, every item with a source link. Idea Radar checks for similar projects and says "similar found" or "no close match found".
- A developer joins free, picks a 5-10% commission, consents, and gets their own CREEM store with a revenue split.
- Supporters pay what they want (Backer, from EUR 3) or subscribe (Beta Pass EUR 8/month, Premium EUR 15/month). Every payment buys something; there is no donate button.
- Releases are checked in an isolated boat sandbox and tested by a Claude agent; a failed check blocks publishing. Premium supporters play the beta in the sandbox.
- Mergeyard earns from Pro (EUR 29/month: unlimited projects, higher limits, Premium tier) and the chosen commission.

## Screenshots

Taken at 1280x720 against the seeded database, in mock mode (no partner keys). Seed content is demo data.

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

For development use `npm run dev`. Run the checks with `npm run gate`. Details, environment variables and a per-screen table of what is real or mocked: `docs/demo/runbook.md` and `deploy/README.md`. Webhooks reach the laptop through `creem listen`; there is no public deploy of the app.

## Architecture

One Next.js 15 (App Router) and TypeScript app with Tailwind 4, Prisma 6 on SQLite, zod and vitest. Four agents built it in parallel, each owning a layer: Agent 1 Core (data, domain, platform: `prisma/`, `src/core/`), Agent 2 Web (screens, components, the demo game and the submission material), Agent 3 Commerce (the CREEM money boundary: `src/commerce/`), Agent 4 Intelligence and execution (Keenable, Claude and boat: `src/intel/`, `src/sandbox/`). Dependencies point inward: web, then the HTTP API, then services, then `CoreService`. Partner SDKs and fetch calls live only in their owner's folder behind an interface with a mock. Shared contracts are in `src/contracts/`; the plan is `docs/BASE_PLAN.md`; logs and hurdles are in `docs/log/` and `docs/hurdles/`.

## Partners and honest status

| Partner | Used for | Status |
|---|---|---|
| Keenable | Community Pulse, Idea Radar | Search and one real Community Pulse (Snake x 2048, 4 sourced items) verified live; Radar live run UNVERIFIED. Mock items, labelled, without a key. Developer Finder and mention monitoring: planned, not built |
| CREEM | Developer stores, pay-what-you-want and subscription checkout, webhooks, commission split, Pro | UNVERIFIED. The CREEM routes were not on main when this README was written. The split is shown as "calculated, not yet split" unless it was created for real |
| boat | Isolated sandboxes for release checks and Premium play | Create, setup, prompt and stop verified live by smoke script. Full release check live and the iframe in a real browser UNVERIFIED. Mock sandbox serves the local demo build, labelled |
| Claude | Agent test reports and summaries | JSON output verified live by smoke script; reports are labelled "[MOCK" without a key |

Mergeyard says "checked", not "secure". Releases need the developer's right to share code and assets: a required checkbox at publish and a report button. There is no automated licence checker (team decision).

## Credits

- `games/snake2048/`: original work written for this hackathon, no third-party code or assets. See `games/snake2048/CREDITS.md`.
- Keenable, CREEM, boat and Claude (Anthropic) provide the partner services listed above.

## Licence

TBD (to be chosen before submission; the demo game's author grants an MIT-style licence, see its CREDITS.md).
