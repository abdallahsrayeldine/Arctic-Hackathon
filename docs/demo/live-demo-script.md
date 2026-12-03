# Mergeyard live demo: "Snakes in a Merge" (about 2 minutes)

Theme: **trusted hosting.** A developer ships a game, Mergeyard checks it in an isolated sandbox, and players run it safely in the browser or the boat sandbox, then get the build to run themselves.

## Start everything with one command
`./demo.sh` (or `./demo.sh --fresh` to reset to the seed and onboard on camera). It stops old processes and starts both CREEM listeners, writing their secrets to .env.local without printing them. The developer store listener starts by itself after onboarding. It also starts the free demo server and the app, then opens the log windows and the browser. Ctrl+C stops everything.
For the sandbox-testing scene: `npm run demo:sandbox` (A1). It creates a real boat sandbox, runs the smoke test, prints the report and deletes the sandbox.

## What demo.sh does for you (manual fallback)
1. Terminal 1: `npx @creem_io/cli@0.11.0 listen --environment test --forward-to http://localhost:3000/api/webhooks/creem/platform`.
2. Terminal 2: a second `creem listen` for the developer store, `--forward-to http://localhost:3000/api/webhooks/creem/<devStoreId>`. A1 ran this for the live check.
3. Put each listener's secret in `.env.local` before starting the app. Get it with `npx @creem_io/cli@0.11.0 webhooks list --environment test` and then `webhooks secret <id>`. Never show this on screen.
4. Terminal 3: `npm run dev`, plus `node scripts/demo-server.mjs` for the free demo origin on :4001.
5. Have the CREEM dashboard open in **Test Mode** in a second tab. Test card: 4242 4242 4242 4242, any future date, any CVC.

## Story and clicks
| s | Who | Click | Say |
|---|---|---|---|
| 0-10 | - | Home | "Players want small, weird games, but downloading random builds is risky. Mergeyard is trusted hosting: every build is checked in a sandbox before anyone runs it." |
| 10-25 | Mia (member) | Modding & Merging → idea "Snake x 2048" → votes, Community Pulse | "The community asked for it. Pulse shows real demand with a source link on every point (Keenable)." |
| 25-40 | Dev | /developer/onboard → commission 10%, consent → Create store | "Free onboarding: the developer gets their own CREEM store, and our 10% commission is a real CREEM revenue split." |
| 40-55 | Sam (supporter) | Project page → free demo (iframe) → play "Snakes in a Merge" (merge quips pop up) → Back €10 → CREEM test checkout → pay 4242 | "The free demo runs on a separate origin in a sandboxed iframe. Sam backs with €10 on CREEM." Show the goal bar and the dashboard sale with our share. |
| 55-70 | Dev | /developer → Go Pro (€29, test card) → limits jump to 100/20/600 → publish a beta release (rights checkbox) → release check passes | "Pro is a subscription in our own CREEM store. Every release is checked in an isolated boat sandbox before publishing." |
| 70-85 | Sam | Buy Premium (€15/mo) → Play in sandbox → the game runs in the boat sandbox. Switch to Mia → Play → refused | "Premium players run the beta in our sandbox. Nobody else can." |
| 85-95 | Dev | Dashboard: sales, our share "split", Pro. CREEM dashboard tab: test payments | "Our income: Pro plus the commission each developer chose, with the split done by CREEM." |

## Honest labels (say them if asked)
- Every payment is CREEM **test mode**. The seed content is demo data. The game is self-made (games/snake2048/CREDITS.md).
- Verified live today: Backer €25, Pro and Premium payments → webhook → access → boat sandbox play (A1's check and the human's own Pro payment).
- **Do not click "Run agent test".** It hangs on the real boat (issue #42, A4).
- **Download:** the plan gives Backers every stable release and Beta Pass holders beta builds to run themselves. In this build that's the release's repository link. There is no one-click download button yet, so say "download" only as the next step.
- Known gap: a refund that arrives before its purchase (rare) is not handled.
