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

## H-A4-004 A live Pulse refresh took 73 seconds, and anonymous play used the wrong error code
- symptom: POST /api/ideas/<id>/pulse took 73 s on the real app (the page looks frozen); a refresh failed once with no logged reason; anonymous play returned code "unauthorized" while the web UI checks "unauthenticated"
- cause: no overall time limit around search, fetch of 10 pages and the model call (measured: search 7 s, fetch 21 s, model 4 s, more on a bad run); A4 routes used their own error code
- fix: refresh is capped at 40 s and fetches 6 pages; on timeout or any failure it refunds, keeps the cached Pulse with a note "refresh timed out/failed, showing the previous result", and logs the reason (code and message only); idea titles are truncated to 120 characters, escaped and sent in an <idea> block marked untrusted; all A4 routes use "unauthenticated"
- test: tests/regressions/a4-004-pulse-bounded-and-play-error-code.test.ts

## H-A4-005 The agent test never produced a report: it needed boat's Claude login, which sandboxes do not get
- symptom: boat accepted the claude-code prompt, then no /home/user/report.json appeared for 8 minutes, no claude process was seen
- cause: boat's event stream (GET /sandboxes/{id}/events) showed usage_limit / auth_expiry "Claude login required". Our sandboxes use noEnv, which withholds all agent logins; the human also decided the test must not use Claude at all
- fix: the agent test is now a scripted smoke test with no AI (src/sandbox/smoke.ts): it serves the build on localhost in the sandbox, loads the page, checks every local script/style/image is served and syntax-checks scripts with node --check; developer code is never executed. No prompt, no login, one sandbox command. Report summary says "Automated smoke test (scripted, no AI)" and funNotes says gameplay was not exercised. BoatClient.agentAuthExpired stays as a tested helper
- test: tests/regressions/a4-005-agent-test-auth-expiry.test.ts (fixture: tests/intel/fixtures/boat-events-auth-expiry.json, redacted real response)
