// Owner: Agent 4. Handler factories for /api/ideas/[id]/pulse, with injected deps.
import type { CoreService } from "../contracts/core";
import type { KeenableClient } from "./keenable";
import type { ClaudeClient } from "./claude";
import { runPulse, PulseError } from "./pulse";
import { ok, fail, userFrom } from "./http";

export interface PulseDeps { core: CoreService; keenable: KeenableClient; claude: ClaudeClient }
type Ctx = { params: Promise<{ id: string }> };

function mapError(e: unknown): Response {
  if (e instanceof PulseError) {
    if (e.code === "quota") return fail("quota", e.message, 429);
    return fail(e.code, e.message, 502);
  }
  return fail("internal", "Pulse failed", 500);
}

export function makePulseHandlers(getDeps: () => PulseDeps) {
  return {
    async GET(_req: Request, ctx: Ctx) {
      const { id } = await ctx.params;
      const d = getDeps();
      const idea = await d.core.getIdea(id);
      if (!idea) return fail("not_found", "Idea not found", 404);
      try { return ok(await runPulse({ idea, ...d })); } catch (e) { return mapError(e); }
    },
    async POST(req: Request, ctx: Ctx) {
      const uid = userFrom(req);
      if (!uid) return fail("unauthenticated", "Pick a persona first", 401);
      const { id } = await ctx.params;
      const d = getDeps();
      const dev = await d.core.getDeveloperByUser(uid);
      if (!dev) return fail("forbidden", "Only developers can run a Pulse", 403);
      const idea = await d.core.getIdea(id);
      if (!idea) return fail("not_found", "Idea not found", 404);
      try { return ok(await runPulse({ idea, ...d, developerId: dev.id, refresh: true })); } catch (e) { return mapError(e); }
    },
  };
}
