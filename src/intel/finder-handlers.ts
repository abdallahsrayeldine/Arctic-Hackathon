// Owner: Agent 4. Handler factory for POST /api/developers/search, with injected deps.
import { Body } from "../contracts/api";
import type { CoreService } from "../contracts/core";
import type { KeenableClient } from "./keenable";
import { runFinder } from "./finder";
import { ok, fail, userFrom } from "./http";

export interface FinderDeps { core: CoreService; keenable: KeenableClient }

export function makeFinderHandlers(getDeps: () => FinderDeps) {
  return {
    async POST(req: Request) {
      const uid = userFrom(req);
      if (!uid) return fail("unauthenticated", "Pick a persona first", 401);
      const d = getDeps();
      if (!(await d.core.getUser(uid))) return fail("unauthenticated", "Unknown user", 401);
      const body = Body.developerSearch.safeParse(await req.json().catch(() => null));
      if (!body.success) return fail("bad_request", "query must be at least 3 characters", 400);
      try { return ok(await runFinder({ query: body.data.query, keenable: d.keenable, core: d.core })); }
      catch { return fail("internal", "Developer search failed", 500); }
    },
  };
}
