// A1: feed of followed projects, newest first.
import { getCore } from "../../../core";
import { getPrisma } from "../../../core/db";
import { ok, requireUser, route } from "../../../core/http";
import { listFeed } from "../../../core/services/projects";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const core = getCore();
  const user = await requireUser(req, core);
  return ok(await listFeed(getPrisma(), core, user.id));
});
