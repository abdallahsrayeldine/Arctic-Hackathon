// A1: toggle following a project.
import { getCore } from "../../../../../core";
import { getPrisma } from "../../../../../core/db";
import { ok, requireUser, route } from "../../../../../core/http";
import { toggleFollow } from "../../../../../core/services/projects";

export const dynamic = "force-dynamic";

export const POST = route(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const user = await requireUser(req, getCore());
  return ok(await toggleFollow(getPrisma(), user.id, id));
});
