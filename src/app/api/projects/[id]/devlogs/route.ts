// A1: devlogs. Backers-only entries are omitted unless the viewer is the owner or a backer.
import { Body } from "../../../../../contracts/api";
import { getCore } from "../../../../../core";
import { getPrisma } from "../../../../../core/db";
import { ok, parseBody, requireUser, route } from "../../../../../core/http";
import { createDevlog, listDevlogs, optionalUserId } from "../../../../../core/services/projects";

export const dynamic = "force-dynamic";

export const GET = route(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const core = getCore();
  return ok(await listDevlogs(getPrisma(), core, id, await optionalUserId(req, core)));
});

export const POST = route(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const core = getCore();
  const user = await requireUser(req, core);
  const input = await parseBody(req, Body.devlog);
  return ok(await createDevlog(getPrisma(), core, user.id, id, input), 201);
});
