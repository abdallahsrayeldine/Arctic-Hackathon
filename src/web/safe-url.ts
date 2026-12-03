// Pure URL guards for server-provided links. Never trust a URL for navigation or href without these.

/** Only absolute http(s) URLs. Returns the normalised URL or null. */
export function safeHttpUrl(u: unknown): string | null {
  if (typeof u !== "string" || !u.trim()) return null;
  try {
    const parsed = new URL(u.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Absolute http(s) URL, or a same-site relative path: starts with a single "/", no backslash, no "//" start. */
export function safeCheckoutTarget(u: unknown): string | null {
  if (typeof u !== "string") return null;
  const s = u.trim();
  if (!s) return null;
  if (s.startsWith("/")) {
    if (s.startsWith("//") || s.includes("\\")) return null;
    // Control characters (tab, newline) are stripped by browsers and could turn "/\t/host" into "//host".
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u001f\u007f]/.test(s)) return null;
    return s;
  }
  return safeHttpUrl(s);
}
