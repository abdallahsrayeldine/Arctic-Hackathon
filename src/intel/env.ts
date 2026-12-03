// Owner: Agent 4. Decides live vs mock per partner. Never logs or returns key values.
export type Partner = "keenable" | "claude" | "boat";
const KEY: Record<Partner, string> = { keenable: "KEENABLE_API_KEY", claude: "ANTHROPIC_API_KEY", boat: "BOAT_API_KEY" };

export function mode(p: Partner, env: Record<string, string | undefined> = process.env): "live" | "mock" {
  if (env.MERGEYARD_MOCK === "1") return "mock";
  return env[KEY[p]] ? "live" : "mock";
}
export const apiKey = (p: Partner, env: Record<string, string | undefined> = process.env) => env[KEY[p]] ?? "";
