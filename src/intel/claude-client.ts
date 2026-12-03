// Owner: Agent 4. Wraps @anthropic-ai/sdk behind ClaudeClient. Never logs the key.
import Anthropic from "@anthropic-ai/sdk";
import type { ClaudeClient } from "./claude";
import { apiKey, mode as envMode } from "./env";

export const CLAUDE_MODEL = "claude-sonnet-5-5";

export interface SdkLike {
  messages: { create(args: any): Promise<{ content: { type: string; text?: string }[] }> };
}

/** Deterministic mock: echoes up to 3 URLs found in the user text as labelled items. */
function mockComplete(user: string): string {
  const urls = Array.from(new Set(user.match(/https?:\/\/[^\s)"'<>]+/g) ?? [])).slice(0, 3);
  const pick = (i: number, t: string) => (urls[i] ? [{ text: `${t} (mock data)`, url: urls[i] }] : []);
  return JSON.stringify({ likes: pick(0, "People like the idea"), dislikes: pick(1, "People worry about quality"), requests: pick(2, "People ask for a prototype") });
}

export function createClaudeClient(opts: { sdk?: SdkLike; apiKey?: string; mode?: "live" | "mock" } = {}): ClaudeClient {
  const key = opts.apiKey ?? apiKey("claude");
  const m = opts.mode ?? (opts.sdk ? "live" : opts.apiKey ? "live" : envMode("claude"));
  if (m === "mock") {
    return { mode: "mock", complete: async ({ user }) => mockComplete(user) };
  }
  const sdk: SdkLike = opts.sdk ?? (new Anthropic({ apiKey: key }) as unknown as SdkLike);
  return {
    mode: "live",
    async complete({ system, user, maxTokens }) {
      const res = await sdk.messages.create({ model: CLAUDE_MODEL, max_tokens: maxTokens ?? 1500, system, messages: [{ role: "user", content: user }] });
      return res.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
    },
  };
}
