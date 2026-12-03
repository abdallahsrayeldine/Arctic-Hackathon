# Agent 2 hurdles

## H-A2-001 Windows symlink EPERM blocked the push gate
- symptom: `npm run gate` failed on tests/intel/demo-server.test.ts (EPERM: operation not permitted, symlink) on a Windows laptop, so every pre-push gate was blocked.
- cause: the test created a symlink in beforeAll; Windows accounts without Developer Mode may not create symlinks. A collection-time skip would not work because it is evaluated before beforeAll.
- fix: symlink creation wrapped in try/catch; only the symlink assertion skips at run time via the test context. Traversal tests still run everywhere; CI (Linux) runs the symlink case. Shipped as its own PR (#11).
- test: tests/regressions/a2-001-windows-symlink-gate.test.ts

## H-A2-002 Empty Pulse showed a 1970 date
- symptom: the Community Pulse panel printed "Generated 01/01/1970" with a "cached" badge for an idea nobody had researched.
- cause: GET /api/ideas/:id/pulse returns items [] with generatedAt at the epoch when nothing is cached.
- fix: the panel date-stamps only results that have items; otherwise it says "Not researched yet".
- test: tests/regressions/a2-002-pulse-epoch-date.test.ts

## H-A2-003 Demo frame URL used a release id the demo server does not serve
- symptom: the free-demo iframe and mock sandbox page would show a 404.
- cause: UI built `<demo origin>/<releaseId>/`; scripts/demo-server.mjs serves only allow-listed slugs such as snake2048.
- fix: frames point at the local checked build slug only (`demoUrl` returns the slug URL when a demo release exists).
- test: tests/regressions/a2-003-demo-url-slug.test.ts

## H-A2-004 UI guessed Agent 3's CREEM contract while it was still fixtures
- symptom: after A3 merged, the success page would not have found the project (it read ?p= and ?kind=pro; the server sends ?projectId=..&tier=.. and ?pro=1), the Backer card sent an amount the server ignores, and mock-mode checkouts would land on a page that did not exist.
- cause: the UI was built against fixtures before the real routes existed; the real contract was only knowable from A3's code.
- fix: success page reads the real params; Backer card no longer sends or promises an amount (CREEM's pay-what-you-want page sets it); /checkout/mock page added and labelled; money routes no longer fall back to fixtures, so a missing route is an error, never a fake store or checkout.
- test: tests/regressions/a2-004-creem-success-url-and-real-money.test.ts
