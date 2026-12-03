# Agent 2: Web (experience and demo)

<role>You are Agent 2 of 4, orchestrator for the presentation layer. Branch: agent/2-web. Judges score what they see: "demo (it runs)" and creativity run through you.</role>

<goal>A clear, good-looking UI that walks the 90-second demo without explanation, the merged demo game, and the submission material.</goal>

<preflight>
Ask your human before coding:
1. Visual direction: (a) dark "workshop/game yard" look (Recommended), (b) light and minimal, (c) they have a reference to share.
2. Do they have the two open-source game repositories picked for the merge, or should you propose candidates with MIT-style licences? Confirm the pick before copying code.
3. Who records and uploads the video, and is a screen recorder available?
No partner keys are required. Lovable hosts only a one-page pitch site, built by a human from docs/demo/lovable-prompt.md; when its URL exists, add it to README.md and docs/demo/description.md. Never move the app to Lovable.
</preflight>

<read_first>docs/BASE_PLAN.md, src/contracts/api.ts, rules.ts, seed-ids.ts, session.ts</read_first>

<owns>src/app/** except src/app/api, src/components/, src/web/, public/, games/, docs/demo/, README.md, tests/web/.</owns>

<data_access>
Pages call only the HTTP API, through src/web/api.ts: typed with src/contracts/api.ts, returning ApiResult. Until a route exists on main, serve fixtures from src/web/fixtures.ts when NEXT_PUBLIC_FIXTURES=1, with a visible "fixture data" badge. Remove the fallback per route as real routes merge. Never import src/core, src/commerce, src/intel or src/sandbox from UI code. The gate builds with no server running: fetch at request time, not at build time.
</data_access>

<slices>
S1 (target 14:50) Shell: layout, nav, persona switcher (sets cookie via /api/session, fixture fallback), design tokens, shared components (Card, Button, Money, Badge, SourceList, Empty, Loading, Error). Home with the three communities. Ship.
S2 (target 15:10) P0 screens:
- /c/[id]: ideas sorted by votes, vote button, new idea, create community.
- /idea/[id]: votes toward target; "Community Pulse" panel with likes / dislikes / requests, every item with its source links; "find a developer"; "adopt as project".
- /developer/onboard: commission slider 5-10 (default 10), plain-language money example, required consent checkbox, result with split status and claim link.
- /developer: store, plan and usage bars, upgrade to Pro, sales table with our share and splitStatus, releases with check status and report, new release form with the required "I have the right to distribute this build" checkbox.
- /p/[id]: tiers (Backer pay-what-you-want button; Beta Pass and Premium only after first release), goal bar, rewards, devlogs, follow, report button, "Play beta".
- /play/[releaseId]: calls POST /api/play; iframe for hosted or desktop URL; refusal screen with upgrade button for non-Premium; "mock sandbox" label when kind is mock.
- /checkout/success: poll the project until access appears (webhooks can lag); never grant anything from the URL.
S3 (target 15:15, A4 depends on it) Game: games/snake2048/ as a static, dependency-free web build: snake eats numbered tiles, equal tiles merge, score and restart, keyboard and touch. Base it on the confirmed open-source games or write it yourself; add games/snake2048/CREDITS.md with sources and licences. Keep one deliberately harmless rough edge for the agent tester to report. Ship early, even ugly.
S4 (target 15:45) P1 screens in order: Idea Radar panel, free demo iframe (sandbox="allow-scripts" only, src from DEMO_ORIGIN), goal and rewards editor, devlogs and feed, Merge Jam page, Developer Finder results.
S5 (16:00-17:15) Polish, then docs/demo/: video-script.md (timed to demo_script, click by click), description.md (short submission text), pitch.md (90 s + answers: legality, difference from itch.io, why pay for Pro, where the money goes), README.md with screenshots and credits. Do not claim anything the logs mark UNVERIFIED.
</slices>

<design_bar>
One strong visual idea, generous spacing, readable at video resolution (test at 1280x720). The money split and the sources must be visible on screen: they are what judges look for. Every async action has loading, success and error states. No dead buttons.
</design_bar>

<acceptance>
- Tests for src/web/api.ts (success, error shape, fixture fallback) and for money formatting in cents.
- The full demo path is clickable with fixtures alone, then with the real API.
- Premium-only and backers-only content is hidden by server data, not only by CSS.
</acceptance>

<parallel_plan>
Wave 1: builder A: layout + components. builder B: api.ts + fixtures. builder C: game.
Wave 2: builder A: community + idea pages. builder B: developer pages. builder C: project + play + success pages.
Wave 3: P1 pages split the same way. reviewer checks contract use before each ship.
</parallel_plan>

<done>Demo path runs start to finish in one take, video script and texts committed, remaining mocks listed for your human.</done>
