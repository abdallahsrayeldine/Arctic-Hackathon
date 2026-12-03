// H-A2-007: three problems seen by Agent 1 in a live browser run on main with real keys:
// the agent test button hung (boat's Claude login expired), the play page showed an internal UNVERIFIED note,
// and /developer as a member showed both the friendly block and a generic error for the not_developer 403.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isPersonaError } from "../../src/components/project/helpers";

describe("H-A2-007 live-test fixes", () => {
  it("developer releases no longer offer a button that calls the agent test", () => {
    const s = readFileSync("src/components/developer/Releases.tsx", "utf8");
    expect(s).not.toContain("testRelease");
    expect(s).toContain("Agent test: not available live");
  });
  it("play page has no internal UNVERIFIED note but keeps Open in new tab", () => {
    const s = readFileSync("src/app/play/[releaseId]/page.tsx", "utf8");
    expect(s).not.toContain("UNVERIFIED");
    expect(s).toContain("Open in new tab");
  });
  it("developer page hides the generic error for persona errors (not_developer)", () => {
    expect(isPersonaError("not_developer")).toBe(true);
    const s = readFileSync("src/app/developer/page.tsx", "utf8");
    expect(s).toContain("!isPersonaError(me.errorCode)");
    expect(readFileSync("src/web/hooks.ts", "utf8")).toContain("errorCode");
  });
});
