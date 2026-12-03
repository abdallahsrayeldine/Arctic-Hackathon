# Mergeyard: submission text

## Tagline
Communities decide what to merge, port or revive; developers build it, supporters fund it, Premium supporters play the beta.

## Short description (about 140 words)
Mergeyard is a hackathon prototype where communities vote on ideas to merge, port or revive games and apps. Keenable web research shows what people like, dislike and ask for, with a source link for every item. A developer joins free, picks a 5-10% commission and gets their own CREEM store, with the commission taken as a CREEM revenue split. Supporters join a project's community and pay what they want (from EUR 3) or subscribe to tiers; every payment buys something. Releases are checked in an isolated boat sandbox and tested by a Claude agent before publishing, and Premium supporters play the beta in the sandbox. Mergeyard earns from Pro (EUR 29/month, a subscription for beta and early-access builds and sandbox testing) and the chosen commission. Built today at NS27 Arctic Express.

## Built with
- Keenable: web research for Community Pulse (likes, dislikes, requests with sources) and the Idea Radar (live run UNVERIFIED).
- CREEM: developer stores, pay-what-you-want and subscription checkouts, signed webhooks, the commission split, Pro in our own store. Runs in CREEM test mode.
- boat: isolated sandboxes for release checks and Premium play.
- Claude: agent test reports and summaries.
- Next.js 15, TypeScript, Tailwind 4, Prisma and SQLite.

## Honest status
- Verified live: Keenable search and a real Community Pulse for one idea; Claude JSON output; boat sandbox create, setup, prompt and stop; one real release check (clone, secret scan, npm audit); CREEM test-mode store, products, split and checkout URL via the smoke script (11 of 12 checks, per Agent 3), and the UI redirecting to the real CREEM test checkout ("no real payment is taken") in a headless browser.
- Verified in a headless browser on 3 Dec in real mode: communities, ideas, comments, voting, goal, reward and devlog editors, follow, Merge Jam entry and vote, release creation, and the play page. Where no partner key was set (Keenable, boat, Claude) the results were labelled mock. With MERGEYARD_MOCK=1 checkout goes to a labelled mock page that moves no money.
- Not built: Developer Finder (removed from the UI, its route does not exist) and Pro mention monitoring. The Report button depends on `POST /api/projects/[id]/report`, which was not on main when this was written; until then a click shows a real 404 and nothing is recorded, so reporting is not yet a working safeguard. The release list, "Play beta" link and free demo come from `ProjectView.releases`.
- UNVERIFIED: that the typed pay-what-you-want amount becomes the CREEM charge (sent as `amountCents`, passed to CREEM as the custom price by Agent 3's code; live check pending); live webhook delivery that grants access (needs `creem listen`); the split ("split by CREEM") and Pro with our platform keys; the live agent test (it did not work in the boat sandbox, so reports are labelled mock); the embedded sandbox in a real browser. Without the platform store id the commission shows "calculated, not yet split". Premium access in the demo comes from a real Premium checkout or, if seeded, is stated as "seeded, no real payment".
- Money wording follows mentor answers relayed by a human, not confirmed in writing by CREEM.
- Seed content (users, votes, the Snake x 2048 idea, the Merge Jam) is demo data. Prices are proposals. The demo game is original work.

Links: code https://github.com/abdallahsrayeldine/Arctic-Hackathon | pitch site TBD | video TBD
