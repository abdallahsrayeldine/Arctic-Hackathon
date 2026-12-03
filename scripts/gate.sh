#!/usr/bin/env bash
# The one gate. Runs before every push (git hook) and on every pull request (CI).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
export DATABASE_URL="file:./test.db" MERGEYARD_MOCK=1 NEXT_TELEMETRY_DISABLED=1 NEXT_DIST_DIR=.next-gate
node scripts/check-secrets.mjs
node scripts/check-hurdles.mjs
npx prisma validate
npx prisma generate >/dev/null
rm -f prisma/test.db
npx prisma db push --skip-generate >/dev/null
npx vitest run
npm run build
npx tsc --noEmit
echo "GATE PASSED"
