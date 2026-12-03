# Run the demo on the key laptop

The app runs on the laptop that holds the partner keys. There is no public deploy of the app (Lovable hosts only the separate pitch page). Webhooks reach the laptop through `creem listen`.

Statuses below: **verified** = run by Agent 1 on a real machine; **UNVERIFIED** = written from the plans, not run yet.

## 1. One-time setup
1. Node 22+ and git. `gh auth status` should be logged in.
2. `git clone` the repo, then `npm install`.
   - Windows: run npm from **Git Bash**, or run `npm config set script-shell "C:\Program Files\Git\usr\bin\bash.exe"` once. `gate`, `sync` and `ship` call `bash` (verified).
3. `cp .env.example .env.local` (do not overwrite an existing one) and fill in the keys you hold. Missing keys give labelled mocks, never a crash.
   - `ENCRYPTION_KEY`: 64 hex characters (32 random bytes). Generate once: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`, paste it into `.env.local`, and never commit or share it. Required for `npm run start`: in production mode the app starts without it, but the first time a store key or webhook secret is encrypted or decrypted it throws, so set it before onboarding a developer. In `npm run dev` it falls back to a public development key and warns, so do not store real store keys that way.
   - `APP_URL=http://localhost:3000`, `DEMO_ORIGIN=http://localhost:4001`.
   - Partner keys (`CREEM_PLATFORM_*`, `KEENABLE_API_KEY`, `ANTHROPIC_API_KEY`, `BOAT_API_KEY`) only on the laptop that holds them.
4. Create and seed the database:
   ```
   npm run db:push
   npm run db:seed
   ```
   The seed is idempotent (run it twice, same data) and everything in it is demo data. Re-running it refreshes demo content and dates but leaves the demo developer's store, plan and usage, and sales and entitlements, alone. `db:push` and `db:seed` read `DATABASE_URL` from `.env.local` and default to `file:./dev.db`, which is `prisma/dev.db` (verified).

## 2. Persist the database
The SQLite file is `prisma/dev.db` (gitignored). It survives restarts and rebuilds; back it up by copying the file while the app is stopped. To reset to a clean demo: stop the app, delete `prisma/dev.db`, then `npm run db:push && npm run db:seed`.

## 3. Start the app
Development: `npm run dev` (http://localhost:3000). Dev mode compiles each route on first use; on the Windows test laptop the first `POST /api/releases` took about 3 minutes while the partner SDKs compiled. For the demo use build + start (below), which compiles everything up front.
Demo/recording (faster and closer to production):
```
npm run build
npm run start
```

## 4. Start the demo server (free browser demos, separate origin)
`node scripts/demo-server.mjs` serves only checked stable builds on port 4001 (Agent 4; UNVERIFIED). The app embeds it in `<iframe sandbox="allow-scripts">` from `DEMO_ORIGIN`.

## 5. Forward CREEM webhooks (needs the `creem` CLI)
Platform store (Pro payments), in its own terminal:
```
creem listen --forward-to http://localhost:3000/api/webhooks/creem/platform
```
Each developer store (backer payments), one terminal per store, with the store id shown on the developer dashboard after onboarding:
```
creem listen --forward-to http://localhost:3000/api/webhooks/creem/<storeId>
```
Keep the laptop awake and online while recording. On Windows, stop the dev server before running `npm run gate` or `npm run ship`: a running server locks the Prisma engine DLL and `prisma generate` fails with EPERM. (Agent 3 owns the webhook routes; UNVERIFIED until `scripts/smoke-creem.ts` has passed for real.)

## 6. Check it works
With the app running: `npx tsx scripts/smoke-flow.ts` (verified once on 3 Dec 2026 against `npm run dev` with the seeded database: 13 PASS, 1 SKIP for CREEM, 0 FAIL) walks the demo path against `APP_URL` and prints pass/fail per step. It needs the seeded database and no partner keys for the steps owned by Agent 1; steps that depend on CREEM, Keenable or boat print "skipped (mock or missing key)" when those keys are absent.

## 7. Before recording
- Persona switcher (cookie `my_uid`): Mia = member, Sam = supporter, Dev = developer.
- The seeded developer starts on the Free plan without a store; onboarding and Pro are part of the demo.
- Tell viewers the seed content is demo data.

## 8. Fallback when real checkout is unavailable (opt-in, honest)
If CREEM checkout or webhooks cannot be shown, run `npm run db:seed:fallback` after `npm run db:seed`. It gives Sam (u_supporter) a Premium entitlement on the Snake project, publishes a beta and a stable release (both marked checked and published; they point at `games/snake2048`), and sets the free demo to the stable build, so Premium play and the in-app demo can be shown. It writes **no Sale**, so no income appears from it. It is **not** a real payment: say "seeded, no real payment" on screen or in the voice-over. It is not part of the default seed, and a normal `db:seed` does not undo it (delete `prisma/dev.db`, then `db:push` and `db:seed`, to reset).

## 9. Run in Docker (optional, UNVERIFIED beyond a local mock-mode run)
`docker compose up --build` serves the app on http://localhost:3000 and the free-demo server on :4001. The image runs `db:push` and `db:seed` on start, keeps SQLite in the `db-data` volume, and reads optional keys from `.env.local`. `MERGEYARD_MOCK` defaults to 1. The `demo` service uses `network_mode: host` (Linux) because `scripts/demo-server.mjs` binds 127.0.0.1 only. Checked on 3 Dec 2026: build, seed, `/`, `/api/communities`, `/snake2048/` all answered; no partner key was used.
**TODO for Agent 1:** you said you still need to install something. When you add dependencies, system packages or env vars, update `Dockerfile` (system packages go in the `apt-get install` line; `npm ci` picks up package.json) and `docker-compose.yml` (env vars), set `ENCRYPTION_KEY` in `.env.local`, and re-check with `docker compose up --build`.
