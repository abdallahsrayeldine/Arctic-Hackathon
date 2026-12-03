// Run: tsx --env-file=.env.local scripts/smoke-keenable.ts
// Prints counts, titles and URLs only. Never prints the key.
import { mkdirSync, writeFileSync } from "node:fs";
import { createKeenableClient } from "../src/intel/keenable-client";
import { apiKey } from "../src/intel/env";

const idea = "Snake x 2048";
const queries = [`${idea} game players like`, `${idea} game players dislike complaints`, `${idea} game requests wanted features`];

async function main() {
  const client = createKeenableClient();
  console.log(`mode: ${client.mode}${client.mode === "live" && !apiKey("keenable") ? " (public endpoints)" : ""}`);
  if (client.mode === "mock") console.log("UNVERIFIED: mock mode, no real Keenable call was made.");
  const raw: Record<string, unknown> = {};
  for (const q of queries) {
    const results = await client.search(q, { maxResults: 5, publishedAfter: "365d" });
    raw[q] = results;
    console.log(`\n"${q}": ${results.length} results`);
    for (const r of results) console.log(`- ${r.title}\n  ${r.url}`);
  }
  if (client.mode === "live") {
    mkdirSync("tests/intel/fixtures", { recursive: true });
    const key = apiKey("keenable");
    let text = JSON.stringify({ mode: "live", queries: raw }, null, 2);
    if (key) text = text.split(key).join("[REDACTED]");
    writeFileSync("tests/intel/fixtures/keenable-search.json", text + "\n");
    console.log("\nwrote tests/intel/fixtures/keenable-search.json");
  }
}
main().catch((e) => { console.error(String((e as Error).message)); process.exit(1); });
