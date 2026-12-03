import { Body } from "../../../../../contracts/api";
import { getPrisma } from "../../../../../core/db";
import { ok, parseBody, requireUser, route } from "../../../../../core/http";
import { voteEntry } from "../../../../../core/services/jams";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const POST = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const { projectId } = await parseBody(req, Body.jamVote);
  return ok(await voteEntry(getPrisma(), user.id, id, projectId));
});
