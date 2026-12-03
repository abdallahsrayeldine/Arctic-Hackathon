import { describe, it, expect, vi } from "vitest";
import { createClaudeClient } from "../../src/intel/claude-client";

describe("claude client", () => {
  it("mock mode is deterministic, labelled JSON", async () => {
    const c = createClaudeClient({ mode: "mock" });
    const a = await c.complete({ system: "s", user: "see https://a.com/x and https://b.com" });
    expect(c.mode).toBe("mock");
    expect(a).toBe(await c.complete({ system: "s", user: "see https://a.com/x and https://b.com" }));
    expect(JSON.parse(a).likes[0].text).toContain("mock data");
  });
  it("live mode calls sdk with model and joins text", async () => {
    const create = vi.fn().mockResolvedValue({ content: [{ type: "text", text: "{" }, { type: "text", text: "}" }] });
    const c = createClaudeClient({ sdk: { messages: { create } }, apiKey: "k" });
    expect(await c.complete({ system: "S", user: "U" })).toBe("{}");
    expect(create.mock.calls[0][0]).toMatchObject({ model: "claude-sonnet-5-5", system: "S" });
  });
});
