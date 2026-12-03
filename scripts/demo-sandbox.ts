// Demo: an automated test of a build, run inside a real boat sandbox. Run: npm run demo:sandbox
// Creates a sandbox, clones the demo repo, runs the fixed smoke script (no AI login needed), prints the report, deletes the sandbox.
// Usage: npm run demo:sandbox [-- <repoUrl> <subdir>]  (default: the demo repo, games/snake2048). Never prints keys or sandbox URLs.
import { createBoatClient } from "../src/sandbox/boat-client";
import { CHECK_NETWORK } from "../src/sandbox/release";
import { parseReport } from "../src/sandbox/report";
import { SMOKE_REPORT_PATH, SMOKE_SCRIPT, SMOKE_SCRIPT_PATH } from "../src/sandbox/smoke";
import { buildCheckSetupScript, parseSubdir } from "../src/sandbox/validate";
import { DEMO_REPO_URL } from "../src/core/seed-data";

const repoUrl = process.argv[2] ?? DEMO_REPO_URL;
const subdir = process.argv[3] ?? "games/snake2048";
const sub = parseSubdir(subdir);
if (sub === null) { console.error("Bad subdir."); process.exit(2); }

const boat = createBoatClient();
const t0 = Date.now();
const secs = () => `${Math.round((Date.now() - t0) / 1000)}s`;
const say = (m: string) => console.log(`[${secs()}] ${m}`);

if (boat.mode === "mock") {
  console.log("UNVERIFIED: mock mode (no BOAT_API_KEY). Nothing below ran in a real sandbox.");
  process.exit(1);
}

let id: string | null = null;
try {
  say(`creating an isolated sandbox for ${repoUrl.replace(/^https:\/\//, "")} (${subdir})`);
  const box = await boat.create({ labels: { purpose: "demo-sandbox-test" }, setupScript: buildCheckSetupScript({ repoUrl, subdir }), network: CHECK_NETWORK });
  id = box.id;
  for (;;) {
    const s = await boat.get(id);
    if (s.setupStatus === "done") break;
    if (s.setupStatus === "failed") throw new Error("setup failed: repository could not be cloned or installed");
    if (Date.now() - t0 > 180_000) throw new Error("setup timed out");
    await new Promise((r) => setTimeout(r, 2000));
  }
  say("sandbox ready, repository cloned inside it");

  await boat.writeFile(id, SMOKE_SCRIPT_PATH, SMOKE_SCRIPT);
  say("running the automated smoke test inside the sandbox (serves the build, loads it, syntax-checks scripts)");
  const run = await boat.exec(id, `python3 ${SMOKE_SCRIPT_PATH} '/home/user/repo${sub ? `/${sub}` : ""}'`, { timeoutSeconds: 90 });
  say(`test process exit code ${run.exitCode}`);

  const parsed = parseReport(await boat.readFile(id, SMOKE_REPORT_PATH));
  if (!parsed.ok) throw new Error("the report was not valid");
  console.log("\n=== TEST REPORT (real, from inside the sandbox) ===");
  console.log("summary:", parsed.report.summary);
  console.log("problems:", parsed.report.bugs.length === 0 ? "none found" : "");
  for (const b of parsed.report.bugs) console.log(`  - [${b.severity}] ${b.title}`);
  console.log("note:", parsed.report.fun_notes);
  console.log("====================================================\n");
} catch (e) {
  console.error("FAILED:", e instanceof Error ? e.message : "unknown error");
  process.exitCode = 1;
} finally {
  if (id) {
    try { await boat.stop(id); } catch { /* ignore */ }
    try { await boat.remove(id); } catch { /* ignore */ }
    say("sandbox stopped and deleted");
  }
}
