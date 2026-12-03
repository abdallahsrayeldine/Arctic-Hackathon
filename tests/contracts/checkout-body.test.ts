import { describe, expect, it } from "vitest";
import { Body } from "../../src/contracts/api";

describe("Body.checkout", () => {
  it("accepts an optional pay-what-you-want amount of at least the Backer minimum", () => {
    expect(Body.checkout.safeParse({ projectId: "p", tier: "backer" }).success).toBe(true);
    expect(Body.checkout.safeParse({ projectId: "p", tier: "backer", amountCents: 1000 }).success).toBe(true);
    expect(Body.checkout.safeParse({ projectId: "p", tier: "backer", amountCents: 299 }).success).toBe(false);
    expect(Body.checkout.safeParse({ projectId: "p", tier: "backer", amountCents: 10.5 }).success).toBe(false);
  });
});
