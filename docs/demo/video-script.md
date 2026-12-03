# Mergeyard: 90-second demo video script

Target: 2 minutes maximum on YouTube (the timed script below is 90 s, leaving room for an intro and outro card). Recorded on the key laptop, 1280x720 browser window, seeded database.

Honesty rules while recording: say "checked", never "secure". Say "no close match found" or "similar found", never "never done before". Say once, out loud, that the seed content is demo data. Never say "donate". Whatever is labelled MOCK on screen, say so in the voice-over instead of hiding it.

## Status of each step (read before recording)

| Step | Depends on | Status when this was written |
|---|---|---|
| Community, ideas, voting | Agent 1 routes | Real routes. Community, idea, comment, vote and new idea verified on 3 Dec in a headless browser (real mode, seeded database copy, no partner keys) |
| Community Pulse with sources | Keenable | One real run for Snake x 2048 verified by Agent 4 (4 sourced items, only "likes"). Without `KEENABLE_API_KEY` it shows items labelled mock. On 3 Dec the refresh button called the real route and, after 5 runs, showed the server's quota message |
| Store onboarding, commission, split | `POST /api/developers/store` (Agent 3, real route) | REAL CREEM test-mode sandbox store, keyless (created from the UI in a headless browser on 3 Dec). The split read "calculated, not yet split" there because `CREEM_PLATFORM_STORE_ID` is empty; it reads "split by CREEM" only if `CREEM_PLATFORM_STORE_ID` is in `.env.local`; otherwise "calculated, not yet split". Split with real platform keys UNVERIFIED |
| Open Backer tier, Beta Pass on first release | Agent 3 routes | Real CREEM test products created (Backer EUR 3 minimum, Beta EUR 8), seen in a headless browser |
| Backer payment, webhook, goal bar | `POST /api/checkout`, signed CREEM webhook (Agent 3) | Supporter checkout redirects to the real CREEM test checkout ("This is a test checkout: no real payment is taken") with the "Choose your price" dialog (min EUR 3, default shown EUR 10); seen in a headless browser. Completing it and webhook delivery via `creem listen` UNVERIFIED (Agent 3 log). Goal bar and reward unlock render from seed data |
| Free browser demo | a stable release marked as demo | The frame needs a `demoReleaseId`; only `npm run db:seed:fallback` sets it. Whenever the project has a `demoReleaseId` the frame points to the local checked build `http://localhost:4001/snake2048/`. Iframe on the app page UNVERIFIED in a real browser. Fallback below: open `http://localhost:4001/snake2048/` |
| Pro upgrade | `POST /api/developers/pro/checkout` (Agent 3), our CREEM platform store | Needs `CREEM_PLATFORM_API_KEY` (`creem_test_`) on the key laptop; without it 503 "platform_store_unavailable". UNVERIFIED with real platform keys |
| Release check and agent test | boat, Claude | Create release worked on 3 Dec and the check passed, but as a labelled mock check (no boat or Claude key on that laptop; text starts with "[MOCK"). Per Agent 4's log one real release check passed live (clone, secret scan, npm audit); the live agent test did NOT work (no report in 8 minutes), so do not show a real agent-test report: show the labelled mock report and say so |
| Premium play | entitlement from a real Premium checkout plus webhook, or `npm run db:seed:fallback` | Without either, Sam is refused. Verified on 3 Dec for Sam with the fallback seed: kind mock, a "mock sandbox" label embedding the local Snake x 2048 build. A real boat page in the iframe is UNVERIFIED. RISK: see the Premium step |
| Income view | sales rows | Real only after a webhook arrives (live delivery UNVERIFIED); otherwise the table is empty |
| Release list and "Play beta" link | `ProjectView.releases` (published releases, newest first, from `GET /api/projects/[id]`) | No extra route needed. Type-checked and unit-tested, not re-run in a browser |
| Report button | `POST /api/projects/[id]/report` (Agent 1, requested, NOT on main when this was written) | Until it is on main a click shows the server's 404; nothing is recorded, so do not present reporting as a working safeguard. After pulling main run `ls src/app/api/projects/[id]` and look for `report`. If missing, skip the report button on camera |
| Developer Finder | `/api/developers/search` does not exist | Removed from the UI (P1 not built); not part of the demo |

Money steps hit the real CREEM test API unless `MERGEYARD_MOCK=1`; in mock mode checkout opens `/checkout/mock`, a labelled page that moves no money and grants nothing. The success URL is `/checkout/success?projectId=..&tier=..` (`?pro=1` for Pro). Access after payment arrives only through the signed CREEM webhook, forwarded by `creem listen` (CREEM rejects a localhost webhook URL, H-A3-002).

If a step is UNVERIFIED on your machine, dry-run it first. If it still fails, use the fallback line and keep the take. Never fake a result.

## Personas (top-right switcher, sets cookie `my_uid`)

The switcher lists users from `GET /api/session?list=1`. The 11 seeded "Voter N" accounts are hidden, so it shows Dev, Sam and Mia.

- Mia: member (start the video as her).
- Sam: supporter (the switcher shows the name and role from server data). The seed gives Sam no entitlement: he has Premium only after a Premium checkout completes and its webhook arrives, or after the optional `npm run db:seed:fallback` (say "seeded, no real payment").
- Dev: developer, starts on the Free plan with no store.

Switching persona reloads the page. Do it between scenes, not mid-sentence.

## Timed script

### 0-10 s: the problem (no clicking)
- URL: `/` (three communities visible).
- Say: "People already merge, port and revive games and apps with AI help, but the ideas, the money and the testing are scattered. Mergeyard puts them in one yard: communities decide, developers build, supporters fund, and Premium supporters play the beta in a sandbox."
- Show: the four-step strip, then Modding & Merging, Game Porting, App Revival.
- Fallback: if any panel shows a server error, read it honestly and move on; there is no sample-data mode.

### 10-25 s: community votes, sourced demand
- Persona: Mia (member) for the vote; Dev runs the research.
- Before the take (as Dev, outside the recorded time or cut in): open `/idea/i_snake2048?c=c_modding`, click "Refresh research" (only developers see that button; Free = 5 runs per month, do not burn them in rehearsal) and, optionally, "Run Idea Radar" on `/c/c_modding`. Mia cannot run research: for her the buttons are replaced by "Developers run research; you see the latest result."
- Persona: Mia. Click: Modding & Merging (`/c/c_modding`), then the idea "Snake x 2048" (`/idea/i_snake2048?c=c_modding`).
- Click the vote button; the count rises (seed: 11 of target 25, demo data).
- Scroll to Community Pulse (the result of the Dev run; Mia only reads it). Point at one item and its source link. If no run has happened it says "No run yet": switch to Dev, run it, switch back.
- Optional P1, only if it works in rehearsal: on `/c/c_modding` read the Idea Radar result left by the Dev run, in the wording shown ("similar found" or "no close match found").
- Say: "Mia votes. The developer sees demand with sources, found by Keenable web research. Every item links to where it came from. The content is demo data."
- Fallback if the Pulse shows items labelled mock: "These are labelled mock because no Keenable key is set on this build; the real run for this idea returned four sourced items."
- Fallback if the Pulse reads "No run yet" or errors: "Research is unavailable right now." Move on; do not invent items.

### 25-40 s: free onboarding, commission, store and split
- Persona: switch to Dev.
- URL: `/developer` (Free plan, no store), click "Set up store" (`/developer/onboard`).
- Drag the commission slider (5 to 10 percent, default 10) and point at the money example ("a payment of X: you keep Y, Mergeyard gets Z").
- Tick the consent box (required), click "Create my store". Show the result card: split status and claim link (never read the claim token out).
- Say: "Joining is free. The developer chooses Mergeyard's share, five to ten percent, and consents before the store is created in CREEM. This is a CREEM test-mode store, and the share is a real CREEM revenue split on every sale."
- If the badge reads "split by CREEM" (needs `CREEM_PLATFORM_STORE_ID`), say it was created in test mode. Not verified live by Agent 2.
- Fallback if the badge reads "calculated, not yet split" (no platform store id on this laptop): "The split was not created on this build, so the share is recorded and shown as calculated, not yet split."
- Fallback in mock mode: "This build is mocked; the store is labelled mock and nothing was sent to CREEM."

### 40-55 s: free demo, pay what you want, goal bar
- Persona: switch to Mia.
- Free demo: the project page shows a browser demo only when the project has a `demoReleaseId` (a checked stable build set as the demo release); only `npm run db:seed:fallback` sets one. Whenever it is set, the frame points to the local checked build `http://localhost:4001/snake2048/` (needs `node scripts/demo-server.mjs`). If none shows, the fallback is to open `http://localhost:4001/snake2048/` in a second tab for three seconds and say: "This is the self-made demo game, served from its own origin." (Needs `node scripts/demo-server.mjs` running.)
- URL: `/p/p_snake2048`. Show the goal bar ("Polish the game and add touch controls", target EUR 500) and the reward (EUR 25 and up: your name in the game credits).
- The "Backer: pay what you want" card has an amount field (minimum EUR 3, suggested EUR 10). It is sent as `amountCents` and Agent 3's code passes it to CREEM as the custom price; a live check that CREEM charges exactly that amount is pending (UNVERIFIED), so read the price on CREEM's page before claiming it. Type an amount and click "Back this project": the browser goes to the real CREEM test checkout ("This is a test checkout: no real payment is taken"). Pay with a CREEM test card, and land on `/checkout/success?projectId=..&tier=..`, which polls and waits for the webhook before showing access.
- Say: "Every payment buys something. Before the first release, a Backer is a thank-you for joining this project's community: pay what you want from three euros. Access comes from the signed payment webhook, never from the web address."
- Needs `creem listen --forward-to http://localhost:3000/api/webhooks/creem/<storeId>` running and `CREEM_LISTEN_WEBHOOK_SECRET` set. Webhook delivery is UNVERIFIED live: dry-run it.
- Fallback in mock mode: the click goes to `/checkout/mock`: "This build is mocked; no money moves and nothing is granted. The goal bar and reward unlock are real UI over seed data."
- Fallback if the success page keeps waiting: "Webhooks can lag; the page polls and grants nothing until the server says so." Do not claim a payment happened.

### 55-70 s: Pro, release check, agent test
- Persona: Dev. URL: `/developer`.
- Click "Upgrade to Pro EUR 29/month" (needs `CREEM_PLATFORM_API_KEY` as a `creem_test_` key, and `creem listen` forwarding to `/api/webhooks/creem/platform`), pay in the CREEM platform test checkout, return via `/checkout/success?pro=1`; the plan card should read Pro with higher limits once the webhook arrives. UNVERIFIED with real platform keys.
- Under "Your projects" click "Open Backer tier" if it is still closed (creates a real CREEM test product, Backer EUR 3 minimum).
- New release form: version 0.1.0, stage beta, repository `https://github.com/abdallahsrayeldine/Arctic-Hackathon`, subdirectory `games/snake2048`, tick "I have the right to distribute this build", click "Create release". The check status refreshes by itself.
- Click "Run agent test" (uses one monthly agent test). Point at the report: bugs and fun notes. The game has one deliberate harmless rough edge: pressing P hides the score (see `games/snake2048/CREDITS.md`).
- Say: "Pro is a subscription for beta and early-access builds and sandbox testing: unlimited projects, higher limits and the Premium tier. Every release is checked in an isolated sandbox, and an agent test report is produced. A failed check blocks publishing."
- The live agent test did not work in the boat sandbox (Agent 4 log), so the report is normally the labelled mock. Say so; never present a mock report as a real agent run.
- Fallback if the report starts with "[MOCK": "This report is labelled mock: the live agent test is not working on this build."
- Fallback if Pro checkout answers 503 "platform_store_unavailable" (no platform key on this laptop): "Pro is sold in our own CREEM store; this laptop has no platform key, so Pro is not shown live." Show the plan card limits.
- Timing warning: this scene (Pro checkout, release, check, agent test) cannot fit in 15 s live, and the check and agent test can take minutes. Record it with cuts, or start the release check before the scene and cut to the result.
- The release list comes from `ProjectView.releases` (published releases, newest first); no extra route is needed. Nothing is kept in the browser.

### 70-80 s: Premium supporter plays the beta
- RISK: the seed gives Sam no Premium entitlement. It appears after a real CREEM Premium checkout plus its webhook (UNVERIFIED live), or after the optional `npm run db:seed:fallback` (run after `db:seed`; gives Sam Premium plus releases rel_seed_beta and rel_seed_stable and sets the demo release; it writes no sale). If you use the fallback, say out loud: "Premium access here is seeded, no real payment." If neither happened, show the refusal screen and the locked card and say so; do not present Sam as Premium.
- Persona: Sam, URL `/p/p_snake2048`.
- Needs a Premium entitlement from a completed Premium checkout or the seeded fallback; without it the "Play the beta" card is locked.
- If unlocked: click "Play beta 0.1.0" (`/play/<releaseId>?p=p_snake2048`). The link comes from `ProjectView.releases`; if it is missing, open `/play/rel_seed_beta?p=p_snake2048` directly (fallback seed). The game loads in the frame. A "mock sandbox" badge means the locally served demo build is shown, not a boat sandbox.
- If time allows, show the refusal first: as Mia open the same `/play/<releaseId>` and read "Premium is required".
- Say: "Premium supporters play and test beta builds in our sandbox. Everyone else is refused by the server."
- Fallback if the frame stays blank: click "Open in new tab" and say embedding a hosted sandbox still needs a browser check.
- Fallback if Sam is not Premium: show the locked card and the refusal screen and say "Premium access arrives with the payment webhook; it did not complete on this take."

### 80-90 s: income
- Persona: Dev. URL: `/developer`.
- Show the Sales table (amount, "Mergeyard share", split badge, totals) and the plan card (Pro EUR 29/month).
- Say: "Mergeyard earns two ways: Pro subscriptions and the chosen five to ten percent of every sale, a real CREEM split. The label says calculated or split, so nobody is misled."
- Fallback if the table is empty: "No sale reached this build's webhook; the layout shows how the share is reported."

### Jams (optional, only if time remains; skip rather than rush)
URL `/jams`: Merge Jam "Merge two classic games into one", Snake 2048 as entry. Entering and voting in a jam were verified in a headless browser on 3 Dec; check that `/jams` loads before including it.

### Outro (under 10 s, extra card)
GitHub URL, "Keenable research, CREEM payments, boat sandboxes, Claude". Seed content is demo data. Prices are proposals.

## Pre-recording checklist

1. Stop any dev server. On Windows run every npm command from Git Bash.
2. Pull the latest main into your branch, then `npm install`.
3. `.env.local` exists with `ENCRYPTION_KEY` set (required: `npm run start` refuses to run without it). Generate it once with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and paste it into `.env.local` yourself; never print or share it. Also add the partner keys you hold (never show the file on screen). Leave `MERGEYARD_MOCK` empty for real partner calls, or set `MERGEYARD_MOCK=1` for a fully mocked, labelled run.
4. Fresh data: `npm run db:push && npm run db:seed`. For a full reset, stop the app, delete `prisma/dev.db`, then run both. A plain re-seed keeps the developer's store, plan and usage, so delete the database to bring Dev back to Free with no store.
5. Build, then start, not dev: `npm run build && npm run start`. Dev compiles each route on first use (first release call took about 3 minutes on Windows). `NEXT_PUBLIC_*` variables are inlined at build time, so set them before building.
6. Second terminal: `node scripts/demo-server.mjs` (port 4001).
7. Third terminal: `creem listen --forward-to http://localhost:3000/api/webhooks/creem/<storeId>` for the developer store (the id is on the dashboard after onboarding), plus `.../api/webhooks/creem/platform` if you hold platform keys. Put the secret `creem listen` prints into `CREEM_LISTEN_WEBHOOK_SECRET` in `.env.local` yourself and restart the app. Platform keys (`CREEM_PLATFORM_STORE_ID` for the split, `CREEM_PLATFORM_API_KEY` as `creem_test_` for Pro) go in `.env.local` too. For the Premium step without a real checkout, run `npm run db:seed:fallback` after `db:seed`.
8. Smoke check: `npx tsx scripts/smoke-flow.ts` (app running, database seeded); `npx tsx scripts/smoke-creem.ts` if you hold CREEM keys (Agent 3 reports 11 of 12 PASS; live webhook delivery is not covered).
9. Browser at 1280x720, zoom 100 percent, bookmarks bar hidden, notifications off.
10. After pulling main, run `ls src/app/api/projects/[id]` and check that `report` exists (Agent 1 was asked to add it). If not, the Report button shows the server's 404 and records nothing; skip it on camera.
11. Persona: the cookie `my_uid` persists between runs. Start as Mia.
12. Dry-run once, then reset the database before the real take. Research runs are limited (Free = 5 per month): do not burn them in rehearsal.
13. Never show or read out any key, token, claim token or webhook secret.
