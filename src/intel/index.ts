// Owner: Agent 4. One place that builds partner clients (live or labelled mock).
import { mode, apiKey } from "./env";
import { createKeenableClient } from "./keenable-client";
import { createClaudeClient } from "./claude-client";
import { createBoatClient } from "../sandbox/boat-client";
import type { KeenableClient } from "./keenable";
import type { ClaudeClient } from "./claude";
import type { BoatClient } from "../sandbox/boat";

const g = globalThis as unknown as { __intel?: { keenable: KeenableClient; claude: ClaudeClient; boat: BoatClient } };
export function getIntel() {
  return (g.__intel ??= {
    keenable: createKeenableClient({ apiKey: apiKey("keenable"), mode: mode("keenable") }),
    claude: createClaudeClient({ apiKey: apiKey("claude"), mode: mode("claude") }),
    boat: createBoatClient({ apiKey: apiKey("boat"), mode: mode("boat") }),
  });
}
