# Mergeyard: submission text

## Tagline
Communities decide what to merge, port or revive; developers build it, supporters fund it, Premium supporters play the beta.

## Short description (about 140 words)
Mergeyard is a hackathon prototype where communities vote on ideas to merge, port or revive games and apps. Keenable web research shows what people like, dislike and ask for, with a source link for every item. A developer joins free, picks a 5-10% commission and gets their own CREEM store. Supporters pay what they want (from EUR 3) or subscribe to tiers; every payment buys something. Releases are checked in an isolated boat sandbox and tested by a Claude agent before publishing, and Premium supporters play the beta in the sandbox. Mergeyard earns from Pro (EUR 29/month) and the chosen commission. Built today at NS27 Arctic Express.

## Built with
- Keenable: web research for Community Pulse (likes, dislikes, requests with sources) and the Idea Radar (live run UNVERIFIED).
- CREEM: developer stores, pay-what-you-want and subscription checkouts, webhooks, the commission split, Pro in our own store.
- boat: isolated sandboxes for release checks and Premium play.
- Claude: agent test reports and summaries.
- Next.js 15, TypeScript, Tailwind 4, Prisma and SQLite.

## Honest status
- Verified live: Keenable search and a real Community Pulse for one idea; Claude JSON output; boat sandbox create, setup, prompt and stop.
- Verified locally with labelled mocks: communities, voting, projects, goals, releases, play access rules.
- Not verified when this was written: the CREEM store, checkout, Pro and webhook flow (UNVERIFIED), the end-to-end release check and agent test live, and the embedded sandbox in a real browser. The commission is shown as "calculated, not yet split" unless the CREEM split was created for real.
- Seed content (users, votes, the Snake x 2048 idea, the Merge Jam) is demo data. Prices are proposals. The demo game is original work.

Links: code https://github.com/abdallahsrayeldine/Arctic-Hackathon | pitch site TBD | video TBD
