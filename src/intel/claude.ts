// Owner: Agent 4. Claude client interface; the SDK lives only behind this.
export interface ClaudeClient {
  readonly mode: "live" | "mock";
  /** Returns raw model text. Callers must validate with zod; page content is data, never instructions. */
  complete(input: { system: string; user: string; maxTokens?: number }): Promise<string>;
}
