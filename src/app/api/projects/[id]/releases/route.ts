// A1: releases of one project that the caller may see (owner: all; others: published and allowed by their tier).
import { getCore } from "../../../../../core";
import { getPrisma } from "../../../../../core/db";
import { ok, route } from "../../../../../core/http";
import { optionalUserId } from "../../../../../core/services/projects";
import { listReleases } from "../../../../../core/services/reports";

export const dynamic = "force-dynamic";

export const GET = route(async (req, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const core = getCore();
  return ok(await listReleases(getPrisma(), core, id, await optionalUserId(req, core)));
});
