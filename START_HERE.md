# Start here (humans)

## 1. Repository (already done)
The starter is on `main` at https://github.com/abdallahsrayeldine/Arctic-Hackathon.
Owner: add the three teammates under Settings → Collaborators, keep the repo **public** (required for submission), and check that the Actions tab shows a green `ci` run.
Optional: Settings → Branches → require the `gate` status check on main.

## 2. Everyone
Needs: Node 22+, git, GitHub CLI (`gh auth login`), current Claude Code (`claude update`), bash (macOS, Linux or WSL).
One clone per agent (two agents on one laptop = two folders).
```bash
git clone https://github.com/abdallahsrayeldine/Arctic-Hackathon.git mergeyard && cd mergeyard
npm install && cp .env.example .env.local
claude --model sonnet --advisor opus
```
In Claude Code, check with `/advisor` that Opus is set, then paste your line:

| Person | Paste |
|---|---|
| 1 | `You are Agent 1. Read docs/agents/AGENT-1-core.md and carry it out. Start with the preflight questions, then orchestrate subagents in parallel.` |
| 2 | `You are Agent 2. Read docs/agents/AGENT-2-web.md and carry it out. Start with the preflight questions, then orchestrate subagents in parallel.` |
| 3 | `You are Agent 3. Read docs/agents/AGENT-3-commerce.md and carry it out. Start with the preflight questions, then orchestrate subagents in parallel.` |
| 4 | `You are Agent 4. Read docs/agents/AGENT-4-intelligence.md and carry it out. Start with the preflight questions, then orchestrate subagents in parallel.` |

## 3. Keys
Put them only in `.env.local`. Never in chat groups, commits or screenshots. A teammate without a key still builds on mocks; whoever has the key runs `npx tsx --env-file=.env.local scripts/smoke-<partner>.ts` after the agent ships it.
Agents merge their own pull requests when CI is green. Watch the Actions tab.

## 4. Humans only
- Ask the CREEM mentor the three questions in docs/BASE_PLAN.md (money section).
- 16:00 freeze, 16:30 record video, 17:30 submit.

## What was tested
The starter passed `npm run gate` from a clean clone. The secret check, hurdle check and main-push block were tried and refused as expected.
Not tested: `npm run ship`, `npm run sync` against GitHub, and any partner API call.
The advisor is an experimental Claude Code feature: https://code.claude.com/docs/en/advisor
