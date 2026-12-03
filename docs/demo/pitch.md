# Mergeyard: 90-second pitch and prepared answers

## 90-second pitch (about 220 words, read at a calm pace)

People already merge, port and revive games and apps with AI help. But the ideas live in forum threads, the money in tip jars, and the testing nowhere.

Mergeyard puts it in one yard. A community is free for any member to create. Members post ideas and vote: here, "Snake times 2048" has eleven votes toward a target of twenty-five. Before a developer commits, Keenable web research shows what people like, dislike and ask for, and every item links to its source.

A developer joins free, chooses Mergeyard's commission between five and ten percent, consents, and gets their own CREEM store, with Mergeyard's share taken as a real CREEM revenue split. Supporters join a project's community and pay what they want, from three euros, or take a subscription tier. Every payment buys something: a Backer badge and devlogs, a Beta Pass, or Premium.

Every release is checked in an isolated boat sandbox and tested by a Claude agent, and a failed check blocks publishing. Premium supporters play the beta in the sandbox; everyone else is refused by the server.

Mergeyard earns in two ways: Pro at 29 euros a month, a subscription for beta and early-access builds and sandbox testing that raises limits and unlocks Premium, and the commission on every sale in the developer's store.

Status, honestly: a real Keenable search and one real Community Pulse, Claude JSON output, a boat sandbox create-to-stop run and one real release check were checked live. The CREEM store and checkout run for real in test mode: onboarding creates a CREEM test-mode store and checkout opens CREEM's test page, where no real payment is taken. Checked in a headless browser on 3 Dec: community, voting, goal, reward and devlog editors, release creation with a labelled mock check, the real CREEM test store, the real test products and the redirect to CREEM's test checkout, jams, and the play page with a labelled mock sandbox. Not yet verified live: webhook delivery that grants access, the split and Pro with our platform keys, the live agent test (the agent test report is a labelled mock), that the pay-what-you-want amount becomes the CREEM charge (sent as amountCents and passed to CREEM as the custom price; live check pending), and the Report button, which waits for a report route from the core agent (until it is on main the click shows a 404, so reporting is not yet a working safeguard). The seed content is demo data.

## Prepared answers

**Is it legal?**
Communities may discuss and vote on any idea. Anything paid, any free demo and any sandbox build needs the developer's right to share the code and assets: one required checkbox when publishing, plus a Report button on every project (its server route is not on main yet, so today the click shows a 404 and nothing is recorded; we do not claim reporting works as a safeguard). We deliberately have no automated licence checker; that was a team decision, so we do not claim one. The demo game is original work with open credits, and the rule for demos is open-source or self-made games only, licence checked and credited by a person.

**How is this different from itch.io?**
itch.io hosts finished games. Mergeyard starts earlier: a community decides what should exist, sourced research shows the demand, a developer is paid while building (goal, rewards, devlogs), and releases are checked and agent-tested before supporters see them. Premium adds playing unfinished beta builds in an isolated sandbox without installing anything.

**Why would a developer pay for Pro?**
Free gives one project, 5 research runs, 1 agent test and 30 sandbox minutes a month, and can sell Backer and Beta Pass. Pro (EUR 29/month) gives unlimited projects, 100 research runs, 20 agent tests, 600 sandbox minutes, and the right to sell Premium, the tier that lets supporters play betas. If Pro lapses the developer drops to Free limits; existing Premium supporters keep access until their period ends.

**Where does the money go?**
Supporter payments go to the developer's own CREEM store. Mergeyard's share (5 to 10 percent, chosen by the developer) is a real CREEM revenue split. Mergeyard also sells Pro in its own CREEM store. The dashboard shows the share as "split by CREEM" when the platform store id is configured, or "calculated, not yet split" when it is not (or the split could not be created). Our income is Pro plus commission. There is no donate button: every payment buys a product.

**What do CREEM and Keenable do centrally?**
CREEM: developer stores, pay-what-you-want and subscription products, checkout, webhooks that grant access exactly once, the commission split, and Pro. Without it nothing is bought and nothing is unlocked. Store creation and checkout were seen working against CREEM test mode; webhook delivery and the split with our platform keys are UNVERIFIED, see below. Keenable: Community Pulse and Idea Radar, the sourced evidence that tells a developer a project has demand. Without it the community has votes but no evidence. Not built: Developer Finder over public repositories (it was removed from the UI because its route does not exist) and Pro mention monitoring.

**What is mocked?**
Anything labelled "mock" in the UI. There is no fixture or sample-data mode: every button calls a real route and failures show the server's real error. Specifically: without a Keenable key the Pulse shows labelled mock items; without boat and Anthropic keys release checks and agent tests start with "[MOCK"; the mock sandbox serves the local demo build; with MERGEYARD_MOCK=1 checkout goes to a labelled /checkout/mock page that moves no money; the CREEM split and Pro need platform keys that exist only on the key laptop, and live webhook delivery is UNVERIFIED; the live agent test did not work, so its report is a labelled mock; Premium sandbox access in the demo comes from a real Premium checkout or, if seeded, is said out loud as "seeded, no real payment"; seed users, votes, the idea and the jam are demo data. The embedded hosted sandbox is UNVERIFIED in a real browser.

## CREEM mentor answers (relayed by a human, not in writing from CREEM)

1. Commission: the platform's share is a real revenue split on each sale in the developer's store. Not a donation, never worded as one.
2. Backer before the first release is framed as "thank you for joining this project's community", still a product the supporter receives (badge, devlogs, roadmap vote).
3. Pro is described as a subscription for beta and early-access builds and sandbox testing.

Answers came by word of mouth through a team member; confirm in writing if CREEM reviews the submission.
