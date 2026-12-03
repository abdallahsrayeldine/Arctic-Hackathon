import { Body } from "../../../contracts/api";
import { USER_COOKIE } from "../../../contracts/session";
import { getPrisma } from "../../../core/db";
import { HttpError, ok, parseBody, route } from "../../../core/http";
import { getUser, listUsers, requireSessionUser } from "../../../core/services/community";

export const dynamic = "force-dynamic";

/** GET: the current persona; GET ?list=1: every persona (for the switcher, no auth). */
export const GET = route(async (req) => {
  const db = getPrisma();
  if (new URL(req.url).searchParams.get("list") === "1") return ok(await listUsers(db));
  return ok(await requireSessionUser(db, req));
});

/** POST {userId}: sign in as a persona by setting the my_uid cookie. */
export const POST = route(async (req) => {
  const { userId } = await parseBody(req, Body.session);
  const user = await getUser(getPrisma(), userId);
  if (!user) throw new HttpError(404, "not_found", "Unknown user.");
  const res = ok(user);
  res.headers.append("Set-Cookie", `${USER_COOKIE}=${encodeURIComponent(user.id)}; Path=/; SameSite=Lax; Max-Age=2592000`);
  return res;
});
