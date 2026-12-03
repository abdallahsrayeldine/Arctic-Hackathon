// Owner: Agent 3. CREEM webhook signature: HMAC-SHA256 hex of the RAW request body, sent in `creem-signature`.
import { createHmac, timingSafeEqual } from "node:crypto";

const HEX64 = /^[0-9a-fA-F]{64}$/;

/** Never throws. false for an empty secret, a missing header or anything that is not 64 hex characters. */
export function verifyCreemSignature(rawBody: string, header: string | null | undefined, secret: string): boolean {
  if (!secret || typeof header !== "string") return false;
  const given = header.trim();
  if (!HEX64.test(given)) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest();
  return timingSafeEqual(expected, Buffer.from(given, "hex"));
}

/** True if the signature matches any non-empty candidate secret (each candidate is always checked). */
export function verifyAgainstAny(rawBody: string, header: string | null | undefined, secrets: (string | null | undefined)[]): boolean {
  let okAny = false;
  for (const s of secrets) if (s && verifyCreemSignature(rawBody, header, s)) okAny = true;
  return okAny;
}
