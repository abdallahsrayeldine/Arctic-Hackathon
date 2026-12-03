import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from "node:fs";
import { createDemoServer } from "../../scripts/demo-server.mjs";

function get(port: number, p: string, method = "GET"): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: "127.0.0.1", port, path: p, method }, (res) => {
      let b = ""; res.on("data", (c) => (b += c)); res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: b }));
    });
    r.on("error", reject); r.end();
  });
}

let server: http.Server; let port: number;
// Windows refuses to create symlinks without Developer Mode (EPERM); only that one case is skipped there. Linux CI runs it.
let canSymlink = true;
beforeAll(async () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "demo-"));
  mkdirSync(path.join(root, "good")); mkdirSync(path.join(root, "unchecked"));
  writeFileSync(path.join(root, "good", "index.html"), "<h1>game</h1>");
  writeFileSync(path.join(root, "good", "app.js"), "1");
  writeFileSync(path.join(root, "unchecked", "index.html"), "nope");
  writeFileSync(path.join(root, "secret.txt"), "TOPSECRET");
  try {
    symlinkSync(path.join(root, "secret.txt"), path.join(root, "good", "link.txt"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EPERM") throw e;
    canSymlink = false;
  }
  server = createDemoServer({ root, builds: ["good", "../etc", "Bad Slug"] });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  port = (server.address() as { port: number }).port;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe("demo server", () => {
  it("serves an allow-listed build with no cookies", async () => {
    const r = await get(port, "/good/");
    expect(r.status).toBe(200); expect(r.body).toContain("game");
    expect(r.headers["set-cookie"]).toBeUndefined();
    expect((await get(port, "/good/app.js")).headers["content-type"]).toContain("javascript");
  });
  it("refuses builds that are not on the allow-list", async () => {
    expect((await get(port, "/unchecked/")).status).toBe(404);
    expect((await get(port, "/")).status).toBe(404);
  });
  it.each(["/good/../secret.txt", "/good/%2e%2e/secret.txt", "/good/..%2fsecret.txt", "/good/%2E%2E/secret.txt", "/good/..\\secret.txt", "/good/%00", "/../good/index.html", "/good/./index.html", "/good/%5c..%5csecret.txt"])("refuses traversal %s", async (p) => {
    const r = await get(port, p);
    expect([400, 404]).toContain(r.status);
    expect(r.body).not.toContain("TOPSECRET");
  });
  it("does not follow a symlink out of the build", async (ctx) => {
    if (!canSymlink) ctx.skip();
    const r = await get(port, "/good/link.txt");
    expect(r.status).toBe(404); expect(r.body).not.toContain("TOPSECRET");
  });
  it("only allows GET and HEAD", async () => {
    expect((await get(port, "/good/", "POST")).status).toBe(405);
    expect((await get(port, "/good/", "HEAD")).status).toBe(200);
  });
});
