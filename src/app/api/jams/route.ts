import { z } from "zod";
import { getPrisma } from "../../../core/db";
import { ok, parseBody, requireUser, route } from "../../../core/http";
import { createJam, listJams } from "../../../core/services/jams";

export const dynamic = "force-dynamic";

// Contracts are additive-only and owned elsewhere, so this body schema lives here.
const isDate = (s: string) => !Number.isNaN(Date.parse(s));
const jamBody = z
  .object({
    communityId: z.string().min(1),
    theme: z.string().trim().min(2).max(120),
    startsAt: z.string().refine(isDate, "startsAt must be a date"),
    endsAt: z.string().refine(isDate, "endsAt must be a date"),
  })
  .refine((b) => !isDate(b.startsAt) || !isDate(b.endsAt) || Date.parse(b.endsAt) > Date.parse(b.startsAt), { message: "endsAt must be after startsAt", path: ["endsAt"] });

export const GET = route(async (req: Request) => {
  const communityId = new URL(req.url).searchParams.get("communityId") ?? undefined;
  return ok(await listJams(getPrisma(), communityId || undefined));
});

export const POST = route(async (req: Request) => {
  const user = await requireUser(req);
  const body = await parseBody(req, jamBody);
  const jam = await createJam(getPrisma(), user.id, {
    communityId: body.communityId, theme: body.theme, startsAt: new Date(body.startsAt), endsAt: new Date(body.endsAt),
  });
  return ok(jam, 201);
});
