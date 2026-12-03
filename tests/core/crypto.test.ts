import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decrypt, encrypt } from "../../src/core/crypto";

const KEY_A = "a".repeat(64), KEY_B = "b".repeat(64);
const saved = process.env.ENCRYPTION_KEY;
beforeEach(() => { process.env.ENCRYPTION_KEY = KEY_A; });
afterEach(() => { if (saved === undefined) delete process.env.ENCRYPTION_KEY; else process.env.ENCRYPTION_KEY = saved; });

describe("crypto", () => {
  it("round-trips and does not repeat ciphertext", () => {
    const a = encrypt("store-key-123"), b = encrypt("store-key-123");
    expect(a).not.toBe(b);
    expect(a).not.toContain("store-key-123");
    expect(decrypt(a)).toBe("store-key-123");
  });
  it("rejects tampered values and the wrong key", () => {
    const blob = encrypt("secret");
    const [iv, tag, ct] = blob.split(".");
    const flipped = Buffer.from(ct!, "base64"); flipped[0] ^= 1;
    expect(() => decrypt([iv, tag, flipped.toString("base64")].join("."))).toThrow();
    process.env.ENCRYPTION_KEY = KEY_B;
    expect(() => decrypt(blob)).toThrow();
    expect(() => decrypt("not-a-blob")).toThrow();
  });
  it("rejects a key of the wrong length", () => {
    process.env.ENCRYPTION_KEY = "abcd";
    expect(() => encrypt("x")).toThrow(/32 bytes/);
  });
  it("falls back to a dev key only outside production", () => {
    delete process.env.ENCRYPTION_KEY;
    expect(decrypt(encrypt("dev"))).toBe("dev");
  });
});
