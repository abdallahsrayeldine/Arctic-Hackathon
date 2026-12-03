import { getPrisma } from "../../../../../core/db";
import { ok, route } from "../../../../../core/http";
import { requireSessionUser, toggleVote } from "../../../../../core/services/community";

export const dynamic = "force-dynamic";

/** Toggle the signed-in user's vote on this idea. */
export const POST = route(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const db = getPrisma();
  const user = await requireSessionUser(db, req);
  return ok(await toggleVote(db, user.id, id));
});
