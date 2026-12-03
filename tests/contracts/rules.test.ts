import { describe, expect, it } from "vitest";
import { isValidCommission, tierGrants } from "../../src/contracts/rules";
import { userIdFrom } from "../../src/contracts/session";
describe("shared rules", () => {
  it("limits commission to whole numbers from 5 to 10", () => {
    expect([4, 5, 7.5, 10, 11].map(isValidCommission)).toEqual([false, true, false, true, false]);
  });
  it("only Premium opens the sandbox", () => {
    expect(tierGrants("beta", "sandbox")).toBe(false);
    expect(tierGrants("premium", "sandbox")).toBe(true);
  });
  it("reads the persona from the cookie", () => {
    expect(userIdFrom(new Request("http://x", { headers: { cookie: "a=1; my_uid=u_dev" } }))).toBe("u_dev");
  });
});
