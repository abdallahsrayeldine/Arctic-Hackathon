// Owner: Agent 4. Small response helpers shared by A4 routes.
import { userIdFrom } from "../contracts/session";

export const ok = <T>(data: T, status = 200) => Response.json({ ok: true, data }, { status });
export const fail = (code: string, message: string, status: number) =>
  Response.json({ ok: false, error: { code, message } }, { status });
export const userFrom = (req: Request): string | null => userIdFrom(req);
