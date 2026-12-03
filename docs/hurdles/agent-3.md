# Agent 3 hurdles

## H-A3-001 vitest dies with "Bus error (core dumped)" before running any test
- symptom: `npm run gate` and the pre-push hook stopped right after vitest printed RUN; even a single trivial test file crashed, on Node 18 and Node 22.
- cause: `npm install` left a truncated native binary, node_modules/lightningcss-linux-x64-gnu/lightningcss.linux-x64-gnu.node (337 KB instead of 10 MB). Vite loads lightningcss in the vitest main process, and mapping the short file raised SIGBUS. Found with strace (last file mapped before SIGBUS).
- fix: `rm -rf node_modules/lightningcss-linux-x64-gnu && npm cache verify && npm install`. Also, on this laptop non-interactive shells use system Node 18, but CI uses 22: run `source ~/.nvm/nvm.sh` first.
- test: tests/regressions/a3-001-truncated-native-binary.test.ts
