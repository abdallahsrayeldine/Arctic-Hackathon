import { getPrisma } from "../../../core/db";
import { HttpError, ok, requireDeveloper, route } from "../../../core/http";
import { getDashboard } from "../../../core/services/dashboard";

export const dynamic = "force-dynamic";

// No id parameter: the dashboard is always the signed-in developer's own.
export const GET = route(async (req: Request) => {
  const { developer } = await requireDeveloper(req);
  const view = await getDashboard(getPrisma(), developer.id);
  if (!view) throw new HttpError(404, "not_found", "Developer not found.");
  return ok(view);
});
