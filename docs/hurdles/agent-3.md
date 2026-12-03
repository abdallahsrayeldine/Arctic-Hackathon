# Agent 3 hurdles

## H-A3-001 vitest dies with "Bus error (core dumped)" before running any test
- symptom: `npm run gate` and the pre-push hook stopped right after vitest printed RUN; even a single trivial test file crashed, on Node 18 and Node 22.
- cause: `npm install` left a truncated native binary, node_modules/lightningcss-linux-x64-gnu/lightningcss.linux-x64-gnu.node (337 KB instead of 10 MB). Vite loads lightningcss in the vitest main process, and mapping the short file raised SIGBUS. Found with strace (last file mapped before SIGBUS).
- fix: `rm -rf node_modules/lightningcss-linux-x64-gnu && npm cache verify && npm install`. Also, on this laptop non-interactive shells use system Node 18, but CI uses 22: run `source ~/.nvm/nvm.sh` first.
- test: tests/regressions/a3-001-truncated-native-binary.test.ts

## H-A3-002 CREEM rejects an http://localhost webhook URL
- symptom: smoke-creem `register webhook` failed with HTTP 400 "Please provide a valid URL (e.g. https://example.com/webhook)" when APP_URL was http://localhost:3000.
- cause: POST /v1/webhooks needs a public HTTPS URL. The app runs only on the key laptop (no public deploy).
- fix: onboarding keeps the store with webhookSecretEnc null when registration fails. Webhooks reach the app through `creem listen --forward-to http://localhost:3000/api/webhooks/creem/<storeId>`, and both webhook routes also accept CREEM_LISTEN_WEBHOOK_SECRET (the secret `creem listen` prints at startup). Fixture: tests/commerce/fixtures/creem-live-webhooks.json (real, redacted).
- test: tests/regressions/a3-002-creem-rejects-localhost-webhook.test.ts
