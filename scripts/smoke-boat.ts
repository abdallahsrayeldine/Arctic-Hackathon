// Live check for boat. Run: tsx --env-file=.env.local scripts/smoke-boat.ts
// Never prints keys or sandbox URLs.
import { readFileSync } from "node:fs";
import { probeHosted } from "../src/sandbox/hosted-probe";
import { createBoatClient, BoatProviderNotConfiguredError } from "../src/sandbox/boat-client";

const client = createBoatClient();
if (client.mode === "mock") console.log("UNVERIFIED: mock mode (no BOAT_API_KEY); nothing below hit the real boat API.");
const html = readFileSync("games/snake2048/index.html", "utf8");
let id: string | undefined;
try {
  const s = await client.create({
    labels: { app: "mergeyard-smoke" },
    files: [{ path: "/home/user/site/index.html", content: html }],
    setupScript: "#!/usr/bin/env bash\ncd /home/user/site\nnohup python3 -m http.server 8080 >/tmp/http.log 2>&1 &\n",
    hostedPorts: [{ port: 8080, title: "smoke" }],
  });
  id = s.id;
  console.log("created sandbox");
  let info = s;
  for (let i = 0; i < 60 && info.setupStatus !== "done" && info.setupStatus !== "failed"; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    info = await client.get(id);
  }
  console.log("setup status:", info.setupStatus, info.setupError ? "(setup error present)" : "");
  const url = await client.host(id, 8080);
  if (url.startsWith("http")) {
    const r = await probeHosted(url).catch(() => null);
    if (!r) console.log("host fetch failed");
    else {
      console.log("host status:", r.status, "bytes:", r.bytes);
      console.log("X-Frame-Options present:", r.xFrameOptions !== null);
      console.log("CSP frame-ancestors present:", r.frameAncestors);
    }
  } else console.log("host returned non-http (mock) value");
  try {
    const p = await client.prompt(id, "Reply with the word ok.");
    console.log("prompt accepted:", p.promptId ? "yes" : "no");
  } catch (e) {
    if (e instanceof BoatProviderNotConfiguredError) console.log("prompt: 409 provider_not_configured (connect Claude Code provider in boat)");
    else console.log("prompt failed:", e instanceof Error ? e.message : "unknown");
  }
} catch (e) {
  console.log("smoke failed:", e instanceof Error ? e.message : "unknown");
  process.exitCode = 1;
} finally {
  if (id) {
    await client.stop(id).catch(() => {});
    await client.remove(id).catch(() => {});
    console.log("stopped and deleted");
  }
  if (client.mode === "mock") console.log("UNVERIFIED: mock mode");
}
