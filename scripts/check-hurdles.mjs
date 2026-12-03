// Every recorded hurdle needs a regression test, and every regression test needs a record.
import { existsSync, readFileSync, readdirSync } from "node:fs";
const bad = [], referenced = new Set();
for (const f of readdirSync("docs/hurdles").filter((f) => f.endsWith(".md") && f !== "README.md")) {
  const text = readFileSync(`docs/hurdles/${f}`, "utf8");
  for (const block of text.split(/^(?=## H-)/m).filter((b) => b.startsWith("## H-"))) {
    const id = block.split("\n")[0].slice(3);
    const test = block.match(/^- test:\s*`?(tests\/regressions\/[\w./-]+\.test\.ts)`?/m)?.[1];
    if (!test) bad.push(`${f} ${id}: missing "- test: tests/regressions/....test.ts"`);
    else if (!existsSync(test)) bad.push(`${f} ${id}: ${test} does not exist`);
    else referenced.add(test);
  }
}
for (const t of readdirSync("tests/regressions").filter((t) => t.endsWith(".test.ts"))) {
  const path = `tests/regressions/${t}`;
  if (!referenced.has(path)) bad.push(`${path}: not recorded in docs/hurdles`);
  if (/\b(it|test|describe)\.(skip|only|todo)\b/.test(readFileSync(path, "utf8"))) bad.push(`${path}: skip/only/todo not allowed`);
}
if (bad.length) { console.error("HURDLE CHECK FAILED\n" + bad.join("\n")); process.exit(1); }
console.log(`hurdle check ok (${referenced.size} regression tests)`);
