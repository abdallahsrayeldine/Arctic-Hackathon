# Agent 4 hurdles

## H-A4-001 boat hosted URL looked like a 404
- symptom: smoke-boat reported "host status: 404" although the server answered 200 inside the sandbox
- cause: boat hosted URLs answer 302 plus Set-Cookie _port_auth (Secure, HttpOnly, Partitioned) and serve the page only when the cookie is sent; plain fetch drops it
- fix: src/sandbox/hosted-probe.ts follows redirects with a cookie jar; smoke-boat uses it. Real result: final 200, no X-Frame-Options, no CSP frame-ancestors
- test: tests/regressions/a4-001-boat-hosted-cookie-redirect.test.ts
