// Product rule: the UI shows only what real API calls return. No fixtures, static stand-in data or browser-storage data.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) { if (p.split(path.sep).join("/") !== "src/app/api") walk(p, out); }
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}
const files = [...walk("src/app"), ...walk("src/components"), ...walk("src/web")];

describe("UI has no static fallback data", () => {
  it("scans a meaningful set of files", () => expect(files.length).toBeGreaterThan(30));
  it("has no fixtures, fixture flags or localStorage data", () => {
    const hits = files.filter((f) => /fixture|NEXT_PUBLIC_FIXTURES|localStorage/i.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
  it("does not import server layers", () => {
    const hits = files.filter((f) => /from\s+["'][./]*\/?(src\/)?(core|commerce|intel|sandbox)\//.test(readFileSync(f, "utf8").replace(/\r/g, "")) && !f.includes("research-label"));
    expect(hits).toEqual([]);
  });
});
