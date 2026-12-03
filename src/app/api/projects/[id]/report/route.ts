// A1: report that a project's developer has no right to share its code or assets (content rules).
import { Body } from "../../../../../contracts/api";
import { getCore } from "../../../../../core";
import { getPrisma } from "../../../../../core/db";
import { ok, parseBody, requireUser, route } from "../../../../../core/http";
import { createReport } from "../../../../../core/services/reports";

export const dynamic = "force-dynamic";

export const POST = route(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const user = await requireUser(req, getCore());
  const body = await parseBody(req, Body.report);
  return ok(await createReport(getPrisma(), user.id, id, body.reason), 201);
});
