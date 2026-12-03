// Owner: Agent 4. Serves ONLY allow-listed, checked stable builds from games/<slug>/ on its own origin (port 4001).
// No cookies, no directory listing, GET/HEAD only, no path traversal (decoded and resolved paths must stay inside the build).
import http from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".txt": "text/plain; charset=utf-8" };
const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export function createDemoServer({ root, builds }) {
  const allowed = new Set(builds.filter((b) => SLUG.test(b)));
  const send = (res, code, body = "", extra = {}) => {
    res.writeHead(code, {
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
      "content-security-policy": "default-src 'self' 'unsafe-inline' data: blob:; connect-src 'self'",
      ...extra,
    });
    res.end(body);
  };
  return http.createServer(async (req, res) => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "method not allowed", { allow: "GET, HEAD" });
      const raw = (req.url ?? "/").split("?")[0].split("#")[0];
      if (/%2e|%2f|%5c|%00/i.test(raw) || raw.includes("\\") || raw.includes("\0")) return send(res, 400, "bad path");
      let decoded;
      try { decoded = decodeURIComponent(raw); } catch { return send(res, 400, "bad path"); }
      const parts = decoded.split("/").filter((s, i) => !(i === 0 && s === ""));
      if (parts.some((s) => s === ".." || s === "." )) return send(res, 400, "bad path");
      const [slug, ...rest] = parts;
      if (!slug || !allowed.has(slug)) return send(res, 404, "not found");
      if (rest.length === 0 && !raw.endsWith("/")) return send(res, 302, "", { location: `/${slug}/` });
      const base = await fs.realpath(path.join(root, slug)).catch(() => null);
      if (!base) return send(res, 404, "not found");
      let file = path.join(base, ...(rest.length ? rest : ["index.html"]));
      if (rest.length && raw.endsWith("/")) file = path.join(file, "index.html");
      const real = await fs.realpath(file).catch(() => null);
      if (!real || (real !== base && !real.startsWith(base + path.sep))) return send(res, 404, "not found");
      const st = await fs.stat(real);
      if (!st.isFile()) return send(res, 404, "not found");
      const type = TYPES[path.extname(real).toLowerCase()] ?? "application/octet-stream";
      const body = req.method === "HEAD" ? "" : await fs.readFile(real);
      return send(res, 200, body, { "content-type": type });
    } catch {
      return send(res, 500, "error");
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(process.env.DEMO_ROOT ?? "games");
  const builds = (process.env.DEMO_BUILDS ?? "snake2048").split(",").map((s) => s.trim()).filter(Boolean);
  const port = Number(process.env.DEMO_PORT ?? 4001);
  createDemoServer({ root, builds }).listen(port, "127.0.0.1", () => console.log(`demo server on :${port} serving ${builds.join(", ")} (checked builds only)`));
}
