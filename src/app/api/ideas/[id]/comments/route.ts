import { Body } from "../../../../../contracts/api";
import { getPrisma } from "../../../../../core/db";
import { ok, parseBody, route } from "../../../../../core/http";
import { createComment, listComments, requireSessionUser } from "../../../../../core/services/community";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  return ok(await listComments(getPrisma(), id));
});

export const POST = route(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const db = getPrisma();
  const user = await requireSessionUser(db, req);
  const input = await parseBody(req, Body.comment);
  return ok(await createComment(db, user, id, input), 201);
});
