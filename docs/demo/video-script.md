# Mergeyard: 90-second demo video script

Target: 2 minutes maximum on YouTube (the timed script below is 90 s, leaving room for an intro and outro card). Recorded on the key laptop, 1280x720 browser window, seeded database.

Honesty rules while recording: say "checked", never "secure". Say "no close match found" or "similar found", never "never done before". Say once, out loud, that the seed content is demo data. Whatever is labelled MOCK or FIXTURE on screen, say so in the voice-over instead of hiding it.

## Status of each step (read before recording)

| Step | Depends on | Status when this was written |
|---|---|---|
| Community, ideas, voting | Agent 1 routes | Verified over HTTP by Agent 1 (local, seeded database, no partner keys) |
| Community Pulse with sources | Keenable | One real run for Snake x 2048 verified by Agent 4 (4 sourced items, only "likes"). Without `KEENABLE_API_KEY` it shows items labelled mock |
| Store onboarding, commission, split | CREEM routes (Agent 3) | NOT on main when this was written. UNVERIFIED. Split reads "calculated, not yet split" unless `scripts/smoke-creem.ts` passed |
| Backer payment, webhook, goal bar | CREEM checkout and webhook (Agent 3) | UNVERIFIED. Goal bar and reward unlock render from seed data |
| Free browser demo | a stable release marked as demo | The frame needs a `demoReleaseId`; the seed has none. Fallback below: open `http://localhost:4001/snake2048/` |
| Pro upgrade | CREEM platform store | UNVERIFIED |
| Release check and agent test | boat, Claude | Mock text starts with "[MOCK". Boat create/setup/prompt/stop and Claude JSON verified separately by Agent 4; the full check pipeline live is UNVERIFIED |
| Premium play | entitlement from the CREEM webhook | Route verified with a mock sandbox (kind "mock") by Agent 1; the mock play page embeds the local Snake x 2048 build; iframe in a real browser UNVERIFIED. RISK: see the Premium step |
| Income view | sales rows | Real only after a real or replayed webhook; otherwise FIXTURE |

If a step is UNVERIFIED on your machine, dry-run it first. If it still fails, use the fallback line and keep the take. Never fake a result.

## Personas (top-right switcher, sets cookie `my_uid`)

- Mia: member (start the video as her).
- Sam: supporter (the switcher shows the name and role from server data). The seed gives Sam no entitlement: he has Premium only after a Premium checkout completes and its webhook arrives.
- Dev: developer, starts on the Free plan with no store.

Switching persona reloads the page. Do it between scenes, not mid-sentence.

## Timed script

### 0-10 s: the problem (no clicking)
- URL: `/` (three communities visible).
- Say: "People already merge, port and revive games and apps with AI help, but the ideas, the money and the testing are scattered. Mergeyard puts them in one yard: communities decide, developers build, supporters fund, and Premium supporters play the beta in a sandbox."
- Show: the four-step strip, then Modding & Merging, Game Porting, App Revival.
- Fallback: if a "fixture data" badge shows, say "this build is running on sample data".

### 10-25 s: community votes, sourced demand
- Persona: Mia (member).
- Click: Modding & Merging (`/c/c_modding`), then the idea "Snake x 2048" (`/idea/i_snake2048?c=c_modding`).
- Click the vote button; the count rises (seed: 11 of target 25, demo data).
- Scroll to Community Pulse. Point at one item and its source link. Click "Refresh research" only if a research run is left (Free = 5 per month); otherwise show the cached result.
- Optional P1, only if it works in rehearsal: on `/c/c_modding` use Idea Radar and read the wording as shown ("similar found" or "no close match found").
- Say: "Mia votes. The developer sees demand with sources, found by Keenable web research. Every item links to where it came from. The content is demo data."
- Fallback if the Pulse shows items labelled mock: "These are labelled mock because no Keenable key is set on this build; the real run for this idea returned four sourced items."
- Fallback if the Pulse is empty or errors: "Research is unavailable right now." Move on; do not invent items.

### 25-40 s: free onboarding, commission, store and split
- Persona: switch to Dev.
- URL: `/developer` (Free plan, no store), click "Set up store" (`/developer/onboard`).
- Drag the commission slider (5 to 10 percent, default 10) and point at the money example ("a payment of X: you keep Y, Mergeyard gets Z").
- Tick the consent box (required), click "Create my store". Show the result card: split status and claim link.
- Say: "Joining is free. The developer chooses Mergeyard's share, five to ten percent, and consents before the store is created in CREEM. The share is applied through a CREEM revenue split."
- Fallback if the badge reads "calculated, not yet split": "The split could not be created in test mode here, so the share is recorded and shown as calculated, not yet split."
- Fallback if a fixture badge shows: "This step is on fixture data; the CREEM store route was not live on this build."

### 40-55 s: free demo, pay what you want, goal bar
- Persona: switch to Mia.
- Free demo: the project page shows a browser demo only when a checked stable build is set as the project's demo release; the seed leaves that empty. If none shows (the frame needs a `demoReleaseId` and the seed has none), the fallback is to open `http://localhost:4001/snake2048/` in a second tab for three seconds and say: "This is the self-made demo game, served from its own origin." (Needs `node scripts/demo-server.mjs` running.)
- URL: `/p/p_snake2048`. Show the goal bar ("Polish the game and add touch controls", target EUR 500) and the reward (EUR 25 and up: your name in the game credits).
- In "Backer: pay what you want" type 25 (minimum EUR 3, suggested EUR 10); the card says the amount unlocks the reward. Click "Back this project": CREEM test checkout, pay with a CREEM test card, land on `/checkout/success`, which waits for the webhook before showing access.
- Say: "Every payment buys something: a Backer tier, pay what you want from three euros. Access comes from the payment webhook, never from the web address."
- Fallback if checkout is a fixture or unavailable: "Checkout is not connected on this build, so I am not showing a payment. The amount, the reward unlock and the goal bar are real UI over seed data."
- Fallback if the success page keeps waiting: "Webhooks can lag; the page polls and grants nothing until the server says so." Do not claim a payment happened.

### 55-70 s: Pro, release check, agent test
- Persona: Dev. URL: `/developer`.
- Click "Upgrade to Pro EUR 29/month", pay in the CREEM platform test checkout, return; the plan card should read Pro with higher limits.
- Under "Your projects" click "Open Backer tier" if it is still closed.
- New release form: version 0.1.0, stage beta, repository `https://github.com/abdallahsrayeldine/Arctic-Hackathon`, subdirectory `games/snake2048`, tick "I have the right to distribute this build", click "Create release". The check status refreshes by itself.
- Click "Run agent test" (uses one monthly agent test). Point at the report: bugs and fun notes. The game has one deliberate harmless rough edge: pressing P hides the score (see `games/snake2048/CREDITS.md`).
- Say: "Pro unlocks Premium and higher limits. Every release is checked in an isolated sandbox and tested by an agent. A failed check blocks publishing."
- Fallback if the report starts with "[MOCK": "This report is labelled mock: no sandbox or Claude key on this build."
- Fallback if Pro checkout is unavailable: "Pro is sold in our own CREEM store; not connected on this build." Show the plan card limits.
- Timing warning: this scene (Pro checkout, release, check, agent test) cannot fit in 15 s live, and the check and agent test can take minutes. Record it with cuts, or start the release check before the scene and cut to the result.
- Order matters: clear localStorage first (checklist item 10), then create the release in the same browser window you later use for Sam. Release ids live only in this browser's localStorage, so a different browser or a cleared storage loses them (Sam would then have to paste the release id).

### 70-80 s: Premium supporter plays the beta
- RISK: the seed gives Sam no Premium entitlement. It only appears after a real CREEM Premium checkout plus its webhook (Agent 3, not on main when this was written). If that has not happened on this take, show the refusal screen and the locked card and say so truthfully; do not present Sam as Premium.
- Persona: Sam, URL `/p/p_snake2048`.
- Needs a Premium entitlement from a completed Premium checkout; without it the "Play the beta" card is locked.
- If unlocked: click "Play beta 0.1.0" (`/play/<releaseId>?p=p_snake2048`). The game loads in the frame. A "mock sandbox" badge means the locally served demo build is shown, not a boat sandbox.
- If time allows, show the refusal first: as Mia open the same `/play/<releaseId>` and read "Premium is required".
- Say: "Premium supporters play and test beta builds in our sandbox. Everyone else is refused by the server."
- Fallback if the frame stays blank: click "Open in new tab" and say embedding a hosted sandbox still needs a browser check.
- Fallback if Sam is not Premium: show the locked card and the refusal screen and say "Premium access arrives with the payment webhook; it did not complete on this take."

### 80-90 s: income
- Persona: Dev. URL: `/developer`.
- Show the Sales table (amount, "Mergeyard share", split badge, totals) and the plan card (Pro EUR 29/month).
- Say: "Mergeyard earns two ways: Pro subscriptions and the chosen five to ten percent of every sale. The label says calculated or split, so nobody is misled."
- Fallback if the table is empty or a fixture: "No real sale reached this build's webhook; the layout shows how the share is reported."

### Jams (optional, only if time remains; skip rather than rush)
URL `/jams`: Merge Jam "Merge two classic games into one", Snake 2048 as entry. The `/jams` page and the `/feed` page now exist and their Nav links work; still check that `/jams` loads before including it.

### Outro (under 10 s, extra card)
GitHub URL, "Keenable research, CREEM payments, boat sandboxes, Claude". Seed content is demo data. Prices are proposals.

## Pre-recording checklist

1. Stop any dev server. On Windows run every npm command from Git Bash.
2. Pull the latest main into your branch, then `npm install`.
3. `.env.local` exists with `ENCRYPTION_KEY` set (required: `npm run start` refuses to run without it). Generate it once with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and paste it into `.env.local` yourself; never print or share it. Also add the partner keys you hold (never show the file on screen). Leave `MERGEYARD_MOCK` empty for real partner calls, or set `MERGEYARD_MOCK=1` for a fully mocked, labelled run.
4. Fresh data: `npm run db:push && npm run db:seed`. For a full reset, stop the app, delete `prisma/dev.db`, then run both. A plain re-seed keeps the developer's store, plan and usage, so delete the database to bring Dev back to Free with no store.
5. Build, then start, not dev: `npm run build && npm run start`. Dev compiles each route on first use (first release call took about 3 minutes on Windows). `NEXT_PUBLIC_*` variables are inlined at build time, so set them before building.
6. Second terminal: `node scripts/demo-server.mjs` (port 4001).
7. Third terminal: `creem listen --forward-to http://localhost:3000/api/webhooks/creem/platform`, plus one `creem listen` per developer store using the store id on the dashboard.
8. Smoke check: `npx tsx scripts/smoke-flow.ts` (app running, database seeded); `npx tsx scripts/smoke-creem.ts` if you hold CREEM keys, once it exists on main.
9. Browser at 1280x720, zoom 100 percent, bookmarks bar hidden, notifications off.
10. Clear localStorage and sessionStorage for localhost:3000 (DevTools, Application, Clear site data) so releases from rehearsals do not appear.
11. Persona: the cookie `my_uid` persists between runs. Start as Mia.
12. Dry-run once, then reset the database before the real take. Research runs are limited (Free = 5 per month): do not burn them in rehearsal.
13. Never show or read out any key, token, claim token or webhook secret.
