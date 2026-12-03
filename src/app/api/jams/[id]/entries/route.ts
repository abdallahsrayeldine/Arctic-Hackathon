import { Body } from "../../../../../contracts/api";
import { getPrisma } from "../../../../../core/db";
import { ok, parseBody, requireUser, route } from "../../../../../core/http";
import { enterJam, listEntries } from "../../../../../core/services/jams";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  return ok(await listEntries(getPrisma(), id));
});

export const POST = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const { projectId } = await parseBody(req, Body.jamEntry);
  return ok(await enterJam(getPrisma(), user.id, id, projectId), 201);
});
