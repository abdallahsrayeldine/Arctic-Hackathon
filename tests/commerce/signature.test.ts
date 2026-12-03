import { describe, expect, it } from "vitest";
import { verifyCreemSignature } from "../../src/commerce/signature";
import { WEBHOOK_SECRET, sign } from "./helpers";

const body = JSON.stringify({ id: "evt_1", eventType: "checkout.completed", created_at: 1, object: { id: "ch_1" } });

describe("verifyCreemSignature", () => {
  it("accepts the HMAC-SHA256 hex of the raw body", () => {
    expect(verifyCreemSignature(body, sign(body, WEBHOOK_SECRET), WEBHOOK_SECRET)).toBe(true);
  });
  it("rejects a tampered body", () => {
    const header = sign(body, WEBHOOK_SECRET);
    expect(verifyCreemSignature(body.replace("ch_1", "ch_2"), header, WEBHOOK_SECRET)).toBe(false);
  });
  it("rejects a body that was re-serialised (whitespace changes the raw bytes)", () => {
    const header = sign(body, WEBHOOK_SECRET);
    expect(verifyCreemSignature(JSON.stringify(JSON.parse(body), null, 2), header, WEBHOOK_SECRET)).toBe(false);
  });
  it("rejects a signature made with the wrong secret", () => {
    expect(verifyCreemSignature(body, sign(body, "whsec_other"), WEBHOOK_SECRET)).toBe(false);
  });
  it("rejects a missing or empty header", () => {
    expect(verifyCreemSignature(body, null, WEBHOOK_SECRET)).toBe(false);
    expect(verifyCreemSignature(body, "", WEBHOOK_SECRET)).toBe(false);
  });
  it("returns false (never throws) on garbage headers", () => {
    for (const garbage of ["zz", "not-hex-at-all!!", "abc", "0".repeat(63), "0".repeat(65), "0".repeat(64), "x".repeat(10_000)]) {
      expect(() => verifyCreemSignature(body, garbage, WEBHOOK_SECRET)).not.toThrow();
      expect(verifyCreemSignature(body, garbage, WEBHOOK_SECRET)).toBe(false);
    }
  });
  it("rejects when the secret is empty", () => {
    expect(verifyCreemSignature(body, sign(body, ""), "")).toBe(false);
  });
});
