import { describe, it, expect } from "vitest";
import { createBoatClient, BoatProviderNotConfiguredError, BoatError } from "../../src/sandbox/boat-client";

const KEY = "boat_SECRETKEY123";
type Call = { url: string; init: RequestInit; body: any };
function mk(responder: (c: Call) => { status?: number; json?: unknown; text?: string }) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const c = { url: String(url), init, body }; calls.push(c);
    const r = responder(c); const status = r.status ?? 200;
    const txt = r.text ?? JSON.stringify(r.json ?? {});
    return new Response(txt, { status, headers: { "content-type": r.text !== undefined ? "text/plain" : "application/json" } });
  }) as unknown as typeof fetch;
  return { calls, client: createBoatClient({ fetch: f, apiKey: KEY, mode: "live" }) };
}
const sb = { sandbox: { id: "sb1", state: "running", setupStatus: "done", setupError: null } };

describe("boat client create", () => {
  it("always sends noEnv:true, ttlSeconds, no env, bearer auth", async () => {
    const { calls, client } = mk(() => ({ status: 202, json: sb }));
    const spec: any = { env: { X: "1" }, noEnv: false, ttlSeconds: 0, files: [{ path: "/home/user/a", content: "x" }], hostedPorts: [{ port: 8080 }] };
    await client.create(spec);
    await client.create({});
    for (const c of calls) {
      expect(c.url).toBe("https://boat.dev/api/v1/sandboxes");
      expect(c.body.noEnv).toBe(true);
      expect(c.body.ttlSeconds).toBeGreaterThan(0);
      expect("env" in c.body).toBe(false);
      expect(c.body.type).toBe("small");
      expect((c.init.headers as any).Authorization).toBe(`Bearer ${KEY}`);
    }
    expect(calls[0].body.hostedPorts[0]).toEqual({ port: 8080, public: false, title: expect.any(String) });
    expect(calls[1].body.ttlSeconds).toBe(3600);
  });
  it("rejects more than 32 files or 256KB", async () => {
    const { client } = mk(() => ({ json: sb }));
    const files = Array.from({ length: 33 }, (_, i) => ({ path: `/tmp/${i}`, content: "x" }));
    await expect(client.create({ files })).rejects.toThrow();
    await expect(client.create({ files: [{ path: "/tmp/a", content: "x".repeat(256 * 1024 + 1) }] })).rejects.toThrow();
  });
});

describe("boat client other calls", () => {
  it("get/exec/write/read/host/desktop/prompt/stop/remove", async () => {
    const { calls, client } = mk((c) => {
      if (c.url.endsWith("/host")) return { json: { url: "https://x.example/secret" } };
      if (c.url.endsWith("/desktop")) return { json: { desktopUrl: "https://d.example/s" } };
      if (c.url.endsWith("/prompt")) return { status: 202, json: { promptId: "p1" } };
      if (c.url.endsWith("/commands")) return { json: { exitCode: 0, stdout: "o", stderr: "" } };
      if (c.url.includes("/files") && c.init.method === "GET") return { json: { content: "hello" } };
      if (c.init.method === "GET") return { json: sb };
      return { json: {} };
    });
    expect((await client.get("sb1")).setupStatus).toBe("done");
    expect(await client.exec("sb1", "ls", { cwd: "/tmp", timeoutSeconds: 5 })).toEqual({ exitCode: 0, stdout: "o", stderr: "" });
    await client.writeFile("sb1", "/tmp/a", "x");
    expect(await client.readFile("sb1", "/tmp/a")).toBe("hello");
    expect(await client.host("sb1", 8080)).toBe("https://x.example/secret");
    expect(await client.desktop("sb1")).toBe("https://d.example/s");
    expect(await client.prompt("sb1", "hi")).toEqual({ promptId: "p1" });
    await client.stop("sb1");
    await client.remove("sb1");
    const del = calls[calls.length - 1];
    expect(del.init.method).toBe("DELETE");
    expect((del.init.headers as any)["X-Ascii-Confirm-Delete"]).toBe("sb1");
    expect(calls.find((c) => c.url.endsWith("/prompt"))!.body).toEqual({ prompt: "hi", provider: "claude-code" });
  });
  it("readFile handles raw text", async () => {
    const { client } = mk(() => ({ text: "raw body" }));
    expect(await client.readFile("sb1", "/tmp/a")).toBe("raw body");
  });
  it("polls desktop while provisioning", async () => {
    let n = 0;
    const { client } = mk(() => (++n < 3 ? { json: { provisioning: true } } : { json: { desktopUrl: "https://d/x" } }));
    expect(await client.desktop("sb1")).toBe("https://d/x");
  });
  it("409 provider_not_configured throws typed error", async () => {
    const { client } = mk(() => ({ status: 409, json: { error: { code: "provider_not_configured" } } }));
    await expect(client.prompt("sb1", "x")).rejects.toBeInstanceOf(BoatProviderNotConfiguredError);
  });
  it("errors never include key or urls", async () => {
    const { client } = mk(() => ({ status: 500, text: `boom ${KEY} https://secret.example/x` }));
    try { await client.get("sb1"); expect.unreachable(); } catch (e) {
      expect(e).toBeInstanceOf(BoatError);
      expect(String(e)).not.toContain(KEY);
      expect(String(e)).not.toContain("secret.example");
    }
  });
  it("mock mode serves deterministic labelled values with no network", async () => {
    const c = createBoatClient({ mode: "mock" });
    expect(c.mode).toBe("mock");
    const s = await c.create({});
    expect((await c.get(s.id)).setupStatus).toBe("done");
    expect(await c.host(s.id, 8080)).toContain("mock");
    await c.writeFile(s.id, "/tmp/a", "z");
    expect(await c.readFile(s.id, "/tmp/a")).toBe("z");
    await c.remove(s.id);
    await expect(c.get(s.id)).rejects.toThrow();
  });
});
