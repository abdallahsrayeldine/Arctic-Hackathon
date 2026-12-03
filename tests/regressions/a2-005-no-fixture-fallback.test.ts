// H-A2-005 (issue #28): the UI could serve fake data (NEXT_PUBLIC_FIXTURES / src/web/fixtures.ts) when a real route failed,
// and kept release ids and reports in localStorage. A recording must show the real error and only server data.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { api, setApiDeps } from "../../src/web/api";
import { isPersonaError } from "../../src/components/project/helpers";

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) { if (p.split(path.sep).join("/") !== "src/app/api") walk(p, out); } else if (/\.tsx?$/.test(n)) out.push(p);
  }
  return out;
}

describe("H-A2-005 real routes only", () => {
  const files = [...walk("src/app"), ...walk("src/components"), ...walk("src/web")];
  it("has no fixtures module, fixtures flag or localStorage data in the UI", () => {
    expect(existsSync("src/web/fixtures.ts")).toBe(false);
    expect(files.filter((f) => /fixture|NEXT_PUBLIC_FIXTURES|localStorage/i.test(readFileSync(f, "utf8")))).toEqual([]);
  });
  it("a failed real call returns the real error, never fake data", async () => {
    setApiDeps({ fetch: (async () => new Response("<html>404</html>", { status: 404 })) as typeof fetch });
    const r = await api.pulse("i_x");
    expect(r.ok).toBe(false);
    setApiDeps();
  });
  it("report and release list use the real server routes", () => {
    const src = readFileSync("src/web/api.ts", "utf8");
    expect(src).toContain("/report");
    expect(src).toContain("/releases");
  });
  it("signed-out users are recognised with Agent 1's code (unauthenticated)", () => {
    expect(isPersonaError("unauthenticated")).toBe(true);
  });
});
