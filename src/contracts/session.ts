// Persona switcher instead of real auth (hackathon MVP).
export const USER_COOKIE = "my_uid";
export function userIdFrom(req: Request): string | null {
  const header = req.headers.get("x-user-id");
  if (header) return header;
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${USER_COOKIE}=([^;]+)`));
  return m?.[1] ? decodeURIComponent(m[1]) : null;
}
