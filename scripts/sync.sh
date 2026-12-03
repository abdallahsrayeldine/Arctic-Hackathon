#!/usr/bin/env bash
# Pull everyone's work into this branch and show what the other agents did.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
before=$(git rev-parse HEAD)
git fetch -q --prune origin
git merge --no-edit -q origin/main
git diff --quiet "$before" HEAD -- package-lock.json || npm install --no-audit --no-fund
echo "== recent commits on main"; git log origin/main --oneline -12
echo "== agent logs (latest lines)"; for f in docs/log/agent-*.md; do echo "--- $f"; tail -n 8 "$f"; done
echo "== hurdles"; grep -h '^## H-' docs/hurdles/agent-*.md 2>/dev/null | tail -n 15 || true
echo "== other agent branches"; git for-each-ref --sort=-committerdate --format='%(refname:short) %(committerdate:relative) %(subject)' refs/remotes/origin/agent
echo "== pull requests"; gh pr list --state all --limit 8 2>/dev/null || echo "(gh not available)"
