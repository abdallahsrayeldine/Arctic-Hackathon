# Mergeyard: instructions for every Claude Code session in this repo

@docs/BASE_PLAN.md

You are one of four agents building in parallel. Your assignment is the file in `docs/agents/` that your human names. If none is named, ask which agent you are.

Non-negotiables:
1. Edit only paths your plan says you own.
2. Ship only with `npm run ship -- "title"`. Never push to main, force-push or skip hooks.
3. Every hurdle becomes a regression test plus a `docs/hurdles/` entry before the fix ships.
4. Never print, log, commit or send keys, tokens or secrets anywhere.
5. Report only what you actually ran. Label anything untested against the real partner API as UNVERIFIED.
6. Act on your human's computer only inside this repo; ask before anything else.
