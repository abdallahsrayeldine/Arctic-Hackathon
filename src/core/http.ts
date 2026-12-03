// Shared HTTP helpers for every API route (A1, A3, A4). Envelope: { ok: true, data } | { ok: false, error: { code, message } }.
import type { ZodTypeAny, z } from "zod";
import type { CoreService } from "../contracts/core";
import { userIdFrom } from "../contracts/session";
import type { Developer, User } from "../contracts/types";
import { getCore } from "./index";

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export function ok<T>(data: T, status = 200): Response {
  return Response.json({ ok: true, data }, { status });
}

export function fail(code: string, message: string, status = 400): Response {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

/** Wrap a route handler: HttpError becomes the failure envelope, anything else a generic 500 (no internals leaked). */
export function route<C = unknown>(handler: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      return await handler(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) return fail(e.code, e.message, e.status);
      // Name and code only: Prisma messages can embed query arguments (including encrypted store keys).
      const code = (e as { code?: unknown } | null)?.code;
      console.error("route error:", e instanceof Error ? e.name : "unknown", typeof code === "string" ? code : "");
      return fail("internal", "Something went wrong.", 500);
    }
  };
}

/** The signed-in persona (cookie my_uid or x-user-id header). 401 if missing or unknown. */
export async function requireUser(req: Request, core: CoreService = getCore()): Promise<User> {
  const id = userIdFrom(req);
  if (!id) throw new HttpError(401, "unauthenticated", "Pick a persona first.");
  const user = await core.getUser(id);
  if (!user) throw new HttpError(401, "unauthenticated", "Unknown user.");
  return user;
}

/** The signed-in user must be a developer. 403 otherwise. */
export async function requireDeveloper(req: Request, core: CoreService = getCore()): Promise<{ user: User; developer: Developer }> {
  const user = await requireUser(req, core);
  const developer = await core.getDeveloperByUser(user.id);
  if (!developer) throw new HttpError(403, "not_developer", "Only developers can do this.");
  return { user, developer };
}

/** Parse and validate a JSON body with a zod schema. 400 with the first problem on failure. */
export async function parseBody<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "bad_json", "Request body must be JSON.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
    throw new HttpError(400, "invalid_body", `${where}${issue?.message ?? "invalid"}`);
  }
  return parsed.data;
}
