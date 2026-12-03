// A1: one project as ProjectView.
import { getCore } from "../../../../core";
import { getPrisma } from "../../../../core/db";
import { ok, route } from "../../../../core/http";
import { getProjectView, optionalUserId } from "../../../../core/services/projects";

export const dynamic = "force-dynamic";

export const GET = route(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const core = getCore();
  return ok(await getProjectView(getPrisma(), core, id, await optionalUserId(req, core)));
});
