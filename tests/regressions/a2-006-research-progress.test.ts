// H-A2-006 (issue #29): a real Pulse refresh took 73 s and the UI showed only a spinner, so it looked frozen.
// Slow real research calls (Pulse refresh, Idea Radar) must show an explicit in-progress state with elapsed seconds.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("H-A2-006 slow research shows progress", () => {
  it("has the elapsed-seconds hook and the progress notice", () => {
    expect(readFileSync("src/web/hooks.ts", "utf8")).toContain("export function useElapsedSeconds");
    const n = readFileSync("src/components/community/ResearchProgress.tsx", "utf8");
    expect(n).toContain("can take a minute");
    expect(n).toContain("previous result stays visible");
  });
  it("is used by both Pulse and Radar while the request is pending", () => {
    for (const f of ["PulsePanel", "IdeaRadar"]) {
      const s = readFileSync(`src/components/community/${f}.tsx`, "utf8");
      expect(s).toContain("<ResearchProgress pending");
    }
  });
});
