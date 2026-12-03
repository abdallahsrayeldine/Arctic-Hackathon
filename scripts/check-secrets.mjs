// Fails if a key or env file is about to be shared.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"]).toString().split("\0").filter(Boolean);
const patterns = [/sk-ant-[A-Za-z0-9_-]{20,}/, /\bboat_[A-Za-z0-9]{24,}/, /\bcreem_(test_)?[A-Za-z0-9]{16,}/, /\bwhsec_[A-Za-z0-9]{16,}/];
// Any real value in a local env file must not appear in the repo, whatever its format.
const local = [".env", ".env.local"].filter(existsSync).flatMap((f) => readFileSync(f, "utf8").split("\n"))
  .map((l) => l.match(/^\s*\w*(KEY|SECRET|TOKEN)\w*\s*=\s*["']?([^"'\s#]{12,})/)?.[2]).filter(Boolean);
const bad = [];
for (const f of files) {
  if (/(^|\/)\.env(\.|$)/.test(f) && !f.endsWith(".env.example")) { bad.push(`${f}: env file`); continue; }
  if (!existsSync(f) || !statSync(f).isFile() || statSync(f).size > 1_000_000) continue;
  const text = readFileSync(f, "utf8");
  if (patterns.some((p) => p.test(text))) bad.push(`${f}: looks like a key`);
  if (local.some((v) => text.includes(v))) bad.push(`${f}: contains a value from your local env file`);
}
if (bad.length) { console.error("SECRET CHECK FAILED\n" + bad.join("\n")); process.exit(1); }
console.log("secret check ok");
