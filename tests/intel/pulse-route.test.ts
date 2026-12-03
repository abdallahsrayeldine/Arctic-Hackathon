import { describe, it, expect, vi } from "vitest";
import { createFakeCore } from "../../src/core/fake";
import { makePulseHandlers } from "../../src/intel/pulse-handlers";
import type { KeenableClient } from "../../src/intel/keenable";
import type { ClaudeClient } from "../../src/intel/claude";

const keenable: KeenableClient = {
  mode: "live",
  search: async () => [{ title: "t", url: "https://a.com/p" }],
  fetchPages: async () => [{ url: "https://a.com/p", content: "love it" }],
};
const claude: ClaudeClient = {
  mode: "live",
  complete: vi.fn().mockResolvedValue(JSON.stringify({ likes: [{ text: "fun", url: "https://a.com/p" }], dislikes: [], requests: [] })),
};
const idea = { id: "i1", communityId: "c1", title: "Snake x 2048", body: "" };

function setup(quotaOk = true, isDev = true) {
  const core = createFakeCore();
  core.getIdea = vi.fn(async (id: string) => (id === "i1" ? (idea as any) : null));
  core.getDeveloperByUser = vi.fn(async () => (isDev ? ({ id: "d1" } as any) : null));
  core.consumeQuota = vi.fn().mockResolvedValue({ ok: quotaOk, remaining: 1 });
  return { core, h: makePulseHandlers(() => ({ core, keenable, claude })) };
}
const ctx = (id = "i1") => ({ params: Promise.resolve({ id }) });
const req = (uid?: string) => new Request("http://x/api", { method: "POST", headers: uid ? { "x-user-id": uid } : {} });

describe("pulse route", () => {
  it("anonymous POST is 401", async () => {
    const r = await setup().h.POST(req(), ctx());
    expect(r.status).toBe(401);
    expect((await r.json()).ok).toBe(false);
  });
  it("non-developer POST is 403", async () => {
    expect((await setup(true, false).h.POST(req("u"), ctx())).status).toBe(403);
  });
  it("developer POST returns ResearchView", async () => {
    const r = await setup().h.POST(req("u"), ctx());
    expect(r.status).toBe(200);
    const b = await r.json();
    expect(b.ok).toBe(true);
    expect(b.data.items[0]).toMatchObject({ group: "likes", text: "fun", sources: ["https://a.com/p"] });
    expect(b.data.cached).toBe(false);
  });
  it("visitor GET costs no quota", async () => {
    const { core, h } = setup();
    const r = await h.GET(new Request("http://x/api"), ctx());
    expect(r.status).toBe(200);
    expect((await r.json()).data.items).toEqual([]);
    expect(core.consumeQuota).not.toHaveBeenCalled();
  });
  it("quota refusal is 429", async () => {
    const r = await setup(false).h.POST(req("u"), ctx());
    expect(r.status).toBe(429);
    expect((await r.json()).error.code).toBe("quota");
  });
  it("unknown idea is 404", async () => {
    expect((await setup().h.GET(new Request("http://x/api"), ctx("nope"))).status).toBe(404);
    expect((await setup().h.POST(req("u"), ctx("nope"))).status).toBe(404);
  });
});
