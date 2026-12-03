// Owner: Agent 4. Handler factory for POST /api/radar, with injected deps.
import { Body } from "../contracts/api";
import type { CoreService } from "../contracts/core";
import type { KeenableClient } from "./keenable";
import { runRadar, RadarError } from "./radar";
import { ok, fail, userFrom } from "./http";

export interface RadarDeps { core: CoreService; keenable: KeenableClient }

export function makeRadarHandlers(getDeps: () => RadarDeps) {
  return {
    async POST(req: Request) {
      const uid = userFrom(req);
      if (!uid) return fail("unauthenticated", "Pick a persona first", 401);
      const body = Body.radar.safeParse(await req.json().catch(() => null));
      if (!body.success) return fail("bad_request", "communityId is required", 400);
      const d = getDeps();
      const dev = await d.core.getDeveloperByUser(uid);
      if (!dev) return fail("forbidden", "Only developers can run Idea Radar", 403);
      try { return ok(await runRadar({ communityId: body.data.communityId, keenable: d.keenable, core: d.core, developerId: dev.id })); }
      catch (e) {
        if (e instanceof RadarError) return fail(e.code, e.message, e.code === "quota" ? 429 : e.code === "unavailable" ? 503 : 502);
        return fail("internal", "Radar failed", 500);
      }
    },
  };
}
