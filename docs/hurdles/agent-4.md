# Agent 4 hurdles

## H-A4-001 boat hosted URL looked like a 404
- symptom: smoke-boat reported "host status: 404" although the server answered 200 inside the sandbox
- cause: boat hosted URLs answer 302 plus Set-Cookie _port_auth (Secure, HttpOnly, Partitioned) and serve the page only when the cookie is sent; plain fetch drops it
- fix: src/sandbox/hosted-probe.ts follows redirects with a cookie jar; smoke-boat uses it. Real result: final 200, no X-Frame-Options, no CSP frame-ancestors
- test: tests/regressions/a4-001-boat-hosted-cookie-redirect.test.ts

## H-A4-002 Failed work kept the developer's quota, and a bad refresh replaced a good Pulse
- symptom: after a failed Pulse refresh, agent test or play, Free quota stayed spent (5 research, 1 agent test, 30 sandbox minutes); a refresh with zero valid items overwrote the real Pulse; mock play URL used the release id and 404ed on the demo server; the real Pulse was invisible in mock mode
- cause: refundQuota (added by A1 after review issue #20) was never called; Pulse saved an empty result; source URL matching was exact apart from a trailing slash
- fix: refund on every failure path in pulse.ts, handlers.ts, play.ts; empty result is bad_output and keeps the cache; tolerant URL match (scheme, www, fragment); mock read falls back to pulse:<id>; mock play uses the demo slug; reports read back from core.getTestReport
- test: tests/regressions/a4-002-failed-work-keeps-quota.test.ts

## H-A4-003 Radar said "similar found" for any search hit
- symptom: every idea read "similar found" with loosely related links; "no close match found" was almost unreachable; mock claimed similarity; an unknown community burned a research run
- cause: the verdict was links.length > 0 with no relevance check
- fix: a hit counts only if its title or snippet contains every part of the idea (both games, or the whole title); mock verdict says "(mock)"; no ideas means no charge and no cache row
- test: tests/regressions/a4-003-radar-verdict-needs-relevance.test.ts
