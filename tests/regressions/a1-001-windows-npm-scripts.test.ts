// H-A1-001: npm runs scripts through cmd.exe on Windows, so POSIX-only syntax in package.json breaks `npm install`.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const scripts: Record<string, string> = JSON.parse(readFileSync("package.json", "utf8")).scripts;

describe("package.json scripts run in cmd.exe and bash", () => {
  for (const [name, cmd] of Object.entries(scripts)) {
    it(`${name} avoids POSIX-only syntax`, () => {
      expect(cmd, "redirect to /dev/null").not.toMatch(/\/dev\/null/);
      expect(cmd, "`|| true`").not.toMatch(/\|\|\s*true\b/);
      expect(cmd, "inline VAR=value prefix").not.toMatch(/^\s*[A-Z_][A-Z0-9_]*=/);
      expect(cmd, "${VAR:-default} expansion").not.toMatch(/\$\{[A-Z_]+:?-/);
    });
  }
  it("install and database scripts go through the node helpers", () => {
    expect(scripts.prepare).toBe("node scripts/setup-hooks.mjs");
    expect(scripts["db:push"]).toMatch(/^node scripts\/with-db-env\.mjs /);
    expect(scripts["db:seed"]).toMatch(/^node scripts\/with-db-env\.mjs /);
  });
});
