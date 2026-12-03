// A1: list and create projects.
import { Body } from "../../../contracts/api";
import { getCore } from "../../../core";
import { getPrisma } from "../../../core/db";
import { ok, parseBody, requireDeveloper, route } from "../../../core/http";
import { createProject, listProjects, optionalUserId } from "../../../core/services/projects";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const core = getCore();
  const url = new URL(req.url);
  if (url.searchParams.get("mine") === "1") {
    const { user, developer } = await requireDeveloper(req, core);
    return ok(await listProjects(getPrisma(), core, { developerId: developer.id, userId: user.id }));
  }
  const userId = await optionalUserId(req, core);
  return ok(await listProjects(getPrisma(), core, { communityId: url.searchParams.get("communityId") || undefined, userId }));
});

export const POST = route(async (req) => {
  const core = getCore();
  const { user, developer } = await requireDeveloper(req, core);
  const input = await parseBody(req, Body.project);
  return ok(await createProject(getPrisma(), core, { userId: user.id, developer }, input), 201);
});
