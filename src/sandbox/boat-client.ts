// Owner: Agent 4. boat.dev client. Never logs or throws key values or sandbox URLs.
import type { BoatClient, SandboxInfo, SandboxSpec } from "./boat";
import { apiKey as envKey, mode as envMode } from "../intel/env";

const BASE = "https://boat.dev/api/v1";
const DEFAULT_TTL = 3600;
const MAX_FILES = 32;
const MAX_BYTES = 256 * 1024;

export class BoatError extends Error {
  constructor(message: string, readonly status?: number) { super(message); this.name = "BoatError"; }
}
export class BoatProviderNotConfiguredError extends BoatError {
  constructor() { super("boat: provider_not_configured (connect the Claude Code provider in boat)", 409); this.name = "BoatProviderNotConfiguredError"; }
}

export interface BoatClientOptions { fetch?: typeof fetch; apiKey?: string; mode?: "live" | "mock" }

export function createBoatClient(opts: BoatClientOptions = {}): BoatClient {
  const mode = opts.mode ?? envMode("boat");
  return mode === "mock" ? createMock() : createLive(opts.fetch ?? globalThis.fetch.bind(globalThis), opts.apiKey ?? envKey("boat"));
}

function createLive(f: typeof fetch, key: string): BoatClient {
  async function call(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<{ status: number; text: string }> {
    let res: Response;
    try {
      res = await f(`${BASE}${path}`, {
        method,
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...extra },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new BoatError("boat: network error");
    }
    const text = await res.text();
    if (!res.ok) {
      if (res.status === 409 && /provider_not_configured/.test(text)) throw new BoatProviderNotConfiguredError();
      throw new BoatError(`boat: request failed (${method} ${path.replace(/[0-9a-f-]{8,}/gi, ":id")}) status ${res.status}`, res.status);
    }
    return { status: res.status, text };
  }
  const json = async (method: string, path: string, body?: unknown, extra?: Record<string, string>) => {
    const { text } = await call(method, path, body, extra);
    try { return text ? JSON.parse(text) : {}; } catch { throw new BoatError("boat: invalid json response"); }
  };
  const info = (j: any): SandboxInfo => {
    const s = j?.sandbox ?? j ?? {};
    return { id: String(s.id), state: String(s.state ?? "unknown"), setupStatus: s.setupStatus ?? null, setupError: s.setupError ?? null };
  };
  const enc = encodeURIComponent;

  return {
    mode: "live",
    async create(spec: SandboxSpec) {
      const files = spec.files ?? [];
      if (files.length > MAX_FILES) throw new BoatError("boat: too many files (max 32)");
      if (files.reduce((n, x) => n + Buffer.byteLength(x.content), 0) > MAX_BYTES) throw new BoatError("boat: files too large (max 256KB)");
      const body: Record<string, unknown> = {
        type: "small",
        ttlSeconds: DEFAULT_TTL,
        noEnv: true,
        labels: spec.labels ?? {},
        setupScript: spec.setupScript,
        hostedPorts: (spec.hostedPorts ?? []).map((p) => ({ port: p.port, public: false, title: p.title ?? `port-${p.port}` })),
        network: spec.network ?? { mode: "open" },
        files,
      };
      return info(await json("POST", "/sandboxes", body, { "Idempotency-Key": crypto.randomUUID() }));
    },
    async get(id) { return info(await json("GET", `/sandboxes/${enc(id)}`)); },
    async exec(id, command, o = {}) {
      const j = await json("POST", `/sandboxes/${enc(id)}/commands`, { command, cwd: o.cwd ?? "/home/user", timeoutSeconds: o.timeoutSeconds ?? 60 });
      return { exitCode: j.exitCode ?? null, stdout: j.stdout ?? "", stderr: j.stderr ?? "" };
    },
    async writeFile(id, path, content) { await json("PUT", `/sandboxes/${enc(id)}/files`, { path, content }); },
    async readFile(id, path) {
      const { text } = await call("GET", `/sandboxes/${enc(id)}/files?path=${enc(path)}`);
      try { const j = JSON.parse(text); if (j && typeof j === "object" && typeof j.content === "string") return j.content; } catch { /* raw */ }
      return text;
    },
    async host(id, port) {
      const j = await json("POST", `/sandboxes/${enc(id)}/host`, { port, public: false });
      if (!j.url) throw new BoatError("boat: host returned no url");
      return String(j.url);
    },
    async desktop(id) {
      for (let i = 0; i < 30; i++) {
        const j = await json("POST", `/sandboxes/${enc(id)}/desktop`);
        if (j.desktopUrl) return String(j.desktopUrl);
        if (!j.provisioning) break;
        await new Promise((r) => setTimeout(r, i < 5 ? 0 : 1000));
      }
      throw new BoatError("boat: desktop not ready");
    },
    async agentAuthExpired(id) {
      const j = await json("GET", `/sandboxes/${enc(id)}/events`);
      const events = Array.isArray(j.events) ? (j.events as { type?: unknown; data?: { limitType?: unknown } }[]) : [];
      return events.some((e) => e.type === "usage_limit" && e.data?.limitType === "auth_expiry");
    },
    async prompt(id, prompt) {
      const j = await json("POST", `/sandboxes/${enc(id)}/prompt`, { prompt, provider: "claude-code" });
      return { promptId: String(j.promptId) };
    },
    async stop(id) { await json("POST", `/sandboxes/${enc(id)}/stop`); },
    async remove(id) { await json("DELETE", `/sandboxes/${enc(id)}`, undefined, { "X-Ascii-Confirm-Delete": id }); },
  };
}

function createMock(): BoatClient {
  const boxes = new Map<string, { files: Map<string, string> }>();
  let n = 0;
  const need = (id: string) => { const b = boxes.get(id); if (!b) throw new BoatError("boat(mock): unknown sandbox"); return b; };
  const mockInfo = (id: string): SandboxInfo => ({ id, state: "running", setupStatus: "done", setupError: null });
  return {
    mode: "mock",
    async create(spec) {
      const id = `mock-sandbox-${++n}`;
      boxes.set(id, { files: new Map((spec.files ?? []).map((x) => [x.path, x.content])) });
      return mockInfo(id);
    },
    async get(id) { need(id); return mockInfo(id); },
    async exec(id, command) { need(id); return { exitCode: 0, stdout: `[mock] ran: ${command.slice(0, 80)}`, stderr: "" }; },
    async writeFile(id, path, content) { need(id).files.set(path, content); },
    async readFile(id, path) { const c = need(id).files.get(path); if (c === undefined) throw new BoatError("boat(mock): file not found"); return c; },
    async host(id, port) { need(id); return `mock://sandbox/${id}/${port}`; },
    async desktop(id) { need(id); return `mock://desktop/${id}`; },
    async prompt(id) { need(id); return { promptId: `mock-prompt-${id}` }; },
    async stop(id) { need(id); },
    async remove(id) { need(id); boxes.delete(id); },
  };
}
