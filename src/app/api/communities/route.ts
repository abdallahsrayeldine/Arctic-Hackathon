import { Body } from "../../../contracts/api";
import { getPrisma } from "../../../core/db";
import { ok, parseBody, route } from "../../../core/http";
import { createCommunity, listCommunities, requireSessionUser } from "../../../core/services/community";

export const dynamic = "force-dynamic";

export const GET = route(async () => ok(await listCommunities(getPrisma())));

export const POST = route(async (req) => {
  const db = getPrisma();
  const user = await requireSessionUser(db, req);
  const input = await parseBody(req, Body.community);
  return ok(await createCommunity(db, user.id, input), 201);
});
