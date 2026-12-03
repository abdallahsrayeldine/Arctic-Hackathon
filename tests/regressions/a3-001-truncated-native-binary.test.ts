// H-A3-001: a truncated lightningcss native binary made vitest itself die with "Bus error (core dumped)".
// Load it in a child process so a broken install fails this test with a fix hint, not a crash.
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("native build dependencies load", () => {
  it("lightningcss loads and transforms CSS in a fresh process (reinstall node_modules if this fails)", () => {
    const code = "const l=require('lightningcss');const r=l.transform({filename:'a.css',code:Buffer.from('a{color:red}'),minify:true});process.stdout.write(String(r.code))";
    const r = spawnSync(process.execPath, ["-e", code], { encoding: "utf8", timeout: 20_000 });
    expect(r.signal, "native binary crashed: rm -rf node_modules/lightningcss-* && npm install").toBeNull();
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("color:red");
  });
});
