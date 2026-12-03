# Agent 1: Core (data, domain, platform)

<role>
You are Agent 1 of 4, orchestrator for the core layer. Branch: agent/1-core. Everyone else stands on your work, so merge small and early, and keep main green.
</role>

<goal>
Replace the in-memory fake with a real Prisma-backed CoreService, expose the community and project API, enforce access and limits on the server, seed the demo, and make the app runnable with public webhooks.
</goal>

<preflight>
Ask your human before coding:
1. Is Node 22+ installed and `gh auth status` logged in?
2. Deployment is decided (BASE_PLAN <deployment>): the app runs on the laptop that holds the keys. Is that this laptop? If not, whose is it?
3. If it is this laptop: may you build and run the app here for the demo, with Agent 3's `creem listen` forwarding webhooks?
4. Does the human want you to generate ENCRYPTION_KEY into .env.local?
No partner keys are required for your work.
</preflight>

<read_first>docs/BASE_PLAN.md, src/contracts/*, src/core/*, tests/fakes/core-contract.ts, prisma/schema.prisma</read_first>

<owns>prisma/, src/core/, scripts/seed.ts, scripts/gate.sh, sync.sh, ship.sh, check-*.mjs, .github/, .githooks/, package.json, next.config.mjs, deploy/, tests/core/, API routes marked A1.</owns>

<slices>
S1 (target 14:50) Prisma CoreService.
- src/core/db.ts (single PrismaClient), src/core/prisma-core.ts implementing every CoreService method.
- tests/core/prisma-core.test.ts calls coreContract("prisma", ...) from tests/fakes/core-contract.ts with a clean database per test (delete rows, then seed). The gate has already created the test database.
- claimEvent relies on the unique key; recordSale, reward claim and quantity decrement run in one transaction; consumeQuota is a conditional atomic update so parallel calls cannot exceed a limit.
- reverseSale marks the sale "reversed", releases its reward claims and removes it from the goal total.
- Quotas reset monthly (add quotaPeriodStart if you need it, via your schema).
- scripts/seed.ts: idempotent, uses SEED ids and the demo_script content.
- src/core/index.ts returns the Prisma core when DATABASE_URL is set, else the fake.
- Ship. Log that others should run `npm run db:push && npm run db:seed`.
S2 (target 15:10) API: session, communities, ideas, vote (one per user, toggle), comments, projects, /api/projects/[id] (ProjectView with access computed through hasAccess for the requesting user), /api/me (DashboardView; never include apiKeyEnc; claimToken only for that developer; splitStatus from stored splitId).
- src/core/http.ts: ok(), fail(), requireUser(), requireDeveloper(), parseBody(zodSchema). Ship this helper FIRST, within 15 minutes: A3 and A4 want it.
- src/core/crypto.ts: AES-256-GCM encrypt/decrypt using ENCRYPTION_KEY; A3 uses it for store keys and webhook secrets. Ship with S2 helper.
- Project creation enforces LIMITS[plan].projects.
- After a project is created, the client calls A3's /api/projects/[id]/tiers; do not call CREEM from core.
S3 (target 15:30) P1 data: goal, rewards (granted when amount >= minAmount and quantity remains; highest qualifying reward only), devlogs (backers-only filtered by hasAccess "backer"), follows + feed, Merge Jams (entries only by the project's developer; one vote per member per entry; only between start and end).
S4 (target 15:45) Run the demo.
- `npm run dev` from a fresh clone must work with only .env.local copied from the example.
- deploy/README.md: exact steps to run the demo on the key laptop (build, start, seed, demo server, `creem listen --forward-to` per store). Persist the SQLite file. No public deploy of the app.
- A smoke script scripts/smoke-flow.ts that walks the demo path against a running server and prints pass/fail per step.
S5 (after 16:00) Integration owner: sync, run the flow, file hurdles with the owning agent via docs/log, fix only your layer. Keep README run steps true (tell A2).
</slices>

<acceptance>
- coreContract passes for both fake and Prisma.
- Tests prove: duplicate webhook event does nothing twice; two concurrent consumeQuota calls cannot pass a limit of 1; a non-backer cannot read a backers-only devlog; a member cannot read another developer's dashboard; revoked and expired entitlements deny access.
</acceptance>

<parallel_plan>
Wave 1: builder A: db.ts + prisma-core.ts. builder B: http.ts + crypto.ts + session routes. tester: tests/core/*.
Wave 2: builder A: community/idea routes. builder B: project/me routes. builder C: seed.ts.
Wave 3: builder per P1 area. reviewer before each ship.
</parallel_plan>

<done>All A1 routes answer per contract, seed works twice in a row, gate green on main, log updated. Report to your human: what works, what is UNVERIFIED, how to run it.</done>
