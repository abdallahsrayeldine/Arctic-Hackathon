import { Body } from "../../../contracts/api";
import { getPrisma } from "../../../core/db";
import { HttpError, ok, parseBody, route } from "../../../core/http";
import { createIdea, listIdeas, optionalSessionUser, requireSessionUser } from "../../../core/services/community";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const communityId = new URL(req.url).searchParams.get("communityId");
  if (!communityId) throw new HttpError(400, "invalid_query", "communityId is required.");
  const db = getPrisma();
  const user = await optionalSessionUser(db, req);
  return ok(await listIdeas(db, communityId, user?.id ?? null));
});

export const POST = route(async (req) => {
  const db = getPrisma();
  const user = await requireSessionUser(db, req);
  const input = await parseBody(req, Body.idea);
  return ok(await createIdea(db, user.id, input), 201);
});
