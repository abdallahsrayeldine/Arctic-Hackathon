# Agent 1 hurdles

## H-A1-001 npm install fails on Windows (POSIX syntax in package.json scripts)
- symptom: `npm install` exited 1 at `prepare` (`git config ... 2>/dev/null || true`); `db:push` and `db:seed` (`DATABASE_URL="${DATABASE_URL:-...}" cmd`) would fail the same way. The failed prepare also left core.hooksPath unset, so the local gate hook did not run.
- cause: npm runs package scripts with cmd.exe on Windows, which has no /dev/null, `|| true` or inline VAR=value.
- fix: scripts/setup-hooks.mjs and scripts/with-db-env.mjs (loads .env.local, defaults DATABASE_URL) replace the shell syntax. `gate`, `sync` and `ship` still need bash on PATH; on Windows run npm from Git Bash or set `npm config set script-shell` to Git's bash.exe.
- test: tests/regressions/a1-001-windows-npm-scripts.test.ts

## H-A1-002 Parallel SQLite transactions time out on the CI runner
- symptom: CI (ubuntu) failed tests/core/prisma-core.acceptance.test.ts: "grants a quantity-3 reward to exactly three of eight parallel sales" timed out at 5000 ms and the stuck transaction made every later test's `beforeEach` hook time out (9 failures). The same suite passed on a fast Windows laptop.
- cause: recordSale/reverseSale use interactive `$transaction`s. SQLite has one writer, so parallel transactions queue inside Prisma and hit its 2 s `maxWait` / 5 s `timeout` on a slow runner; the retry wrapper cannot help once the lock is held by a dead-but-open transaction.
- fix: src/core/prisma-core.ts runs write transactions through a per-client in-process queue (one at a time) and gives them a longer maxWait/timeout. Cross-process contention (app + seed script) is still covered by the busy retry.
- test: tests/regressions/a1-002-sqlite-transactions-overlap.test.ts

## H-A1-003 Free project limit let parallel creates through (flaky race guard)
- symptom: tests/core/projects.test.ts "parallel creates cannot beat the Free limit" failed intermittently (more than one project created for a Free developer).
- cause: the first fix created the row, then kept the oldest `limit` rows by createdAt and deleted its own row if it was not among them. Prisma stamps createdAt before the insert waits for SQLite's single writer, so a later insert can carry an earlier timestamp and two creates can both survive.
- fix: createProject counts and inserts inside the per-client write queue (`serialTx`, now in src/core/db.ts, shared with the Prisma core), so parallel creates cannot interleave; the guard that deleted rows is gone.
- test: tests/regressions/a1-003-project-limit-race.test.ts
