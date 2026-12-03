#!/usr/bin/env bash
# Usage: npm run ship -- "short title"
# Merge main in, push (pre-push runs the gate), open a PR, wait for CI, merge only if green.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
title="${1:?give a short title}"
branch=$(git rev-parse --abbrev-ref HEAD)
[[ $branch == agent/* ]] || { echo "ship only from an agent/* branch"; exit 1; }
[[ -z $(git status --porcelain) ]] || { echo "commit or remove your changes first"; git status --short; exit 1; }
for attempt in 1 2 3; do
  git fetch -q origin
  git merge --no-edit origin/main
  [[ $(git rev-list --count origin/main..HEAD) -gt 0 ]] || { echo "nothing to ship"; exit 0; }
  git push -u origin "$branch"
  if [[ $(gh pr view "$branch" --json state -q .state 2>/dev/null || true) != OPEN ]]; then
    gh pr create --base main --head "$branch" --title "$title" --body "$(git log origin/main..HEAD --pretty='- %s')"
  fi
  sha=$(git rev-parse HEAD); run=""
  for _ in $(seq 1 30); do
    run=$(gh run list --commit "$sha" --workflow ci.yml --event pull_request --json databaseId -q '.[0].databaseId' 2>/dev/null || true)
    [[ -n $run ]] && break; sleep 4
  done
  [[ -n $run ]] || { echo "CI run not found; check the Actions tab"; exit 1; }
  gh run watch "$run" --exit-status --interval 10 || { echo "CI FAILED: gh run view $run --log-failed"; exit 1; }
  git fetch -q origin
  if git merge-base --is-ancestor origin/main HEAD; then
    gh pr merge "$branch" --merge
    echo "MERGED"; exit 0
  fi
  echo "main moved while CI ran; retrying ($attempt/3)"
done
echo "could not merge after 3 attempts"; exit 1
