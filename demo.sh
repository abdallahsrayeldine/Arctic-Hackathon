#!/usr/bin/env bash
# One command to start the whole Mergeyard live demo on the key laptop.
#   ./demo.sh          start (keeps the current database: store, Pro, sales)
#   ./demo.sh --fresh  reset the database to the seed first (run onboarding again on camera)
# Ctrl+C here stops everything. Logs: .demo-logs/*.log. Never prints keys or secrets.
set -uo pipefail
cd "$(dirname "$0")"
ROOT=$PWD
LOGS=$ROOT/.demo-logs
mkdir -p "$LOGS"
export NVM_DIR="$HOME/.nvm"; source "$NVM_DIR/nvm.sh" >/dev/null; nvm use 22 >/dev/null
export PATH="$ROOT/node_modules/.bin:$PATH"
CLI=(npx -y @creem_io/cli@0.11.0)
say() { printf '\033[1;36m[demo]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[demo] %s\033[0m\n' "$*"; exit 1; }

# --- checks -------------------------------------------------------------------
[[ -f .env.local ]] || die ".env.local missing"
grep -qE '^CREEM_PLATFORM_API_KEY="?creem_test_' .env.local || die "CREEM_PLATFORM_API_KEY in .env.local must be a creem_test_ key"
"${CLI[@]}" whoami --environment test >/dev/null 2>&1 || die "creem CLI not logged in: run  npx @creem_io/cli@0.11.0 login --environment test"

setenv() { # setenv KEY VALUE  (writes .env.local without printing the value)
  python3 - "$1" "$2" <<'PY'
import re, sys
k, v = sys.argv[1], sys.argv[2]
p = ".env.local"; s = open(p).read()
line = f"{k}={v}"
s = re.sub(rf"^{k}=.*$", lambda m: line, s, flags=re.M) if re.search(rf"^{k}=", s, re.M) else s.rstrip("\n") + "\n" + line + "\n"
open(p, "w").write(s)
PY
}
listen_ids() { "${CLI[@]}" webhooks list --environment test --json 2>/dev/null | python3 -c '
import json,sys
try: d=json.load(sys.stdin)
except Exception: sys.exit()
for w in (d.get("items",[]) if isinstance(d,dict) else d):
    if str(w.get("url","")).startswith("creem-cli://listen"): print(w.get("id"))'; }
new_listen_secret() { # new_listen_secret "<ids before>"  -> prints the new endpoint's secret
  local before=$1 now new
  for _ in $(seq 1 40); do
    now=$(listen_ids)
    new=$(comm -13 <(sort <<<"$before") <(sort <<<"$now") | head -1)
    if [[ -n $new ]]; then
      "${CLI[@]}" webhooks secret "$new" --environment test --json 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin).get("secret",""))'
      return 0
    fi
    sleep 2
  done
  return 1
}

# --- stop anything from an earlier run ----------------------------------------
say "stopping old app, demo server and creem listeners"
pkill -f "next dev" 2>/dev/null; pkill -f "next-server" 2>/dev/null
pkill -f "scripts/demo-server.mjs" 2>/dev/null; pkill -f "creem listen" 2>/dev/null
sleep 2

PIDS=()
cleanup() { say "stopping demo"; for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null; done; pkill -f "creem listen" 2>/dev/null; pkill -f "next dev" 2>/dev/null; exit 0; }
trap cleanup INT TERM

# --- database -----------------------------------------------------------------
if [[ ${1:-} == --fresh ]]; then
  say "resetting database to the demo seed"
  node scripts/with-db-env.mjs prisma db push --force-reset --skip-generate >"$LOGS/db.log" 2>&1 || die "db reset failed (see $LOGS/db.log)"
fi
npm run -s db:push >>"$LOGS/db.log" 2>&1 && npm run -s db:seed >>"$LOGS/db.log" 2>&1 || die "db push/seed failed (see $LOGS/db.log)"

# --- 1. platform store listener (Pro payments) ---------------------------------
say "starting creem listen for our platform store"
before=$(listen_ids)
"${CLI[@]}" listen --environment test --forward-to http://localhost:3000/api/webhooks/creem/platform >"$LOGS/listen-platform.log" 2>&1 &
PIDS+=($!)
secret=$(new_listen_secret "$before") || die "could not read the platform listener secret"
setenv CREEM_LISTEN_WEBHOOK_SECRET "$secret"; unset secret
say "platform listener ready (secret saved to .env.local)"

# --- 2. free demo origin + app -------------------------------------------------
say "starting free demo server on :4001 and the app on :3000"
node scripts/demo-server.mjs >"$LOGS/demo-server.log" 2>&1 & PIDS+=($!)
npm run -s dev >"$LOGS/app.log" 2>&1 & PIDS+=($!)
for _ in $(seq 1 120); do curl -s -o /dev/null -m 5 http://localhost:3000/ && break; sleep 2; done
curl -s -o /dev/null -m 60 http://localhost:3000/ && say "app is up: http://localhost:3000" || say "app not answering yet, see $LOGS/app.log"

# --- 3. developer store listener (Backer/Beta/Premium), once the store exists ---
dev_listener() {
  local info store
  say "waiting for the developer to create a store (onboarding) to start its listener"
  until info=$(node scripts/with-db-env.mjs tsx scripts/demo-dev-store.ts info 2>/dev/null) && [[ -n $info ]]; do sleep 5; done
  store=${info%%$'\t'*}
  export CREEM_API_KEY=${info#*$'\t'}; unset info
  local before; before=$(listen_ids)
  "${CLI[@]}" listen --environment test --forward-to "http://localhost:3000/api/webhooks/creem/$store" >"$LOGS/listen-dev-store.log" 2>&1 &
  local s; s=$(new_listen_secret "$before") || { say "could not read the developer listener secret"; return; }
  DEV_LISTEN_SECRET=$s node scripts/with-db-env.mjs tsx scripts/demo-dev-store.ts setsecret >/dev/null 2>&1 && say "developer store listener ready for $store"
  unset s CREEM_API_KEY
  wait
}
dev_listener & PIDS+=($!)

# --- windows -------------------------------------------------------------------
if command -v gnome-terminal >/dev/null; then
  for f in listen-platform listen-dev-store app demo-server; do
    touch "$LOGS/$f.log"
    gnome-terminal --title="demo: $f" -- bash -c "tail -n 50 -f '$LOGS/$f.log'" >/dev/null 2>&1
  done
fi
command -v xdg-open >/dev/null && { xdg-open http://localhost:3000 >/dev/null 2>&1; xdg-open https://creem.io/dashboard >/dev/null 2>&1; }

cat <<EOF

  Demo running.  App: http://localhost:3000   Free demo: http://localhost:4001/snake2048/
  CREEM dashboard: switch to Test Mode.  Test card 4242 4242 4242 4242, any future date, any CVC.
  Script: docs/demo/live-demo-script.md   (do NOT click "Run agent test": issue #42)
  On-screen sandbox test (real boat, ~7 s):  npm run demo:sandbox   (A1, does not touch the app database)
  Ctrl+C here stops everything.
EOF
wait
