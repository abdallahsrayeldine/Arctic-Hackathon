// A1: funding goal read (public) and set (owner only).
import { Body } from "../../../../../contracts/api";
import { getCore } from "../../../../../core";
import { getPrisma } from "../../../../../core/db";
import { ok, parseBody, requireUser, route } from "../../../../../core/http";
import { getGoal, setGoal } from "../../../../../core/services/projects";

export const dynamic = "force-dynamic";

export const GET = route(async (_req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  return ok(await getGoal(getPrisma(), id));
});

export const POST = route(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const core = getCore();
  const user = await requireUser(req, core);
  const input = await parseBody(req, Body.goal);
  return ok(await setGoal(getPrisma(), core, user.id, id, input));
});
