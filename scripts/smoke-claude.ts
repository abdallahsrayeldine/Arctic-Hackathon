// Run: npx tsx --env-file=.env.local scripts/smoke-claude.ts. Prints only whether JSON parsed.
import { createClaudeClient } from "../src/intel/claude-client";

const c = createClaudeClient();
const out = await c.complete({ system: 'Reply with strict JSON only: {"ok":true}', user: "ping", maxTokens: 50 });
let parsed = false;
try { JSON.parse(out.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")); parsed = true; } catch {}
console.log(`mode=${c.mode} jsonParsed=${parsed}${c.mode === "mock" ? " (UNVERIFIED: mock mode, no real call)" : ""}`);
