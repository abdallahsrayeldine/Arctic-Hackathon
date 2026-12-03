# Agent 1 hurdles

## H-A1-001 npm install fails on Windows (POSIX syntax in package.json scripts)
- symptom: `npm install` exited 1 at `prepare` (`git config ... 2>/dev/null || true`); `db:push` and `db:seed` (`DATABASE_URL="${DATABASE_URL:-...}" cmd`) would fail the same way. The failed prepare also left core.hooksPath unset, so the local gate hook did not run.
- cause: npm runs package scripts with cmd.exe on Windows, which has no /dev/null, `|| true` or inline VAR=value.
- fix: scripts/setup-hooks.mjs and scripts/with-db-env.mjs (loads .env.local, defaults DATABASE_URL) replace the shell syntax. `gate`, `sync` and `ship` still need bash on PATH; on Windows run npm from Git Bash or set `npm config set script-shell` to Git's bash.exe.
- test: tests/regressions/a1-001-windows-npm-scripts.test.ts
