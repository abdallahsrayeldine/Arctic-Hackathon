// Runs a command with DATABASE_URL set, on any shell (cmd.exe cannot do `VAR=x cmd`).
// Order: real environment, then .env.local, then the default local file.
// Usage: node scripts/with-db-env.mjs prisma db push
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"#]*?)"?\s*(?:#.*)?$/);
    if (m && m[2] !== "" && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}
process.env.DATABASE_URL ||= "file:./dev.db";
const [cmd, ...args] = process.argv.slice(2);
if (!cmd) { console.error("usage: node scripts/with-db-env.mjs <command> [args]"); process.exit(2); }
const r = spawnSync(cmd, args, { stdio: "inherit", shell: true, env: process.env });
process.exit(r.status ?? 1);
