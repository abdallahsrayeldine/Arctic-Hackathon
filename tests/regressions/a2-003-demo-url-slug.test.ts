// H-A2-003: the free-demo iframe and the mock sandbox page built <demo origin>/<releaseId>/, but scripts/demo-server.mjs
// serves only allow-listed slugs (default "snake2048"), so the frame showed a 404. The UI must only ever point at a slug.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEMO_SLUG, demoUrl, localDemoUrl } from "../../src/components/project/helpers";

describe("H-A2-003 demo frames use the allow-listed slug", () => {
  it("never puts a release id in the path", () => {
    expect(demoUrl("rel_seed_stable")).toBe(localDemoUrl());
    expect(demoUrl("rel_seed_stable")).not.toContain("rel_seed_stable");
    expect(demoUrl(null)).toBeNull();
  });
  it("the slug is the one the demo server allow-lists by default, and the build exists", () => {
    expect(DEMO_SLUG).toBe("snake2048");
    expect(readFileSync("scripts/demo-server.mjs", "utf8")).toContain("snake2048");
    expect(existsSync(`games/${DEMO_SLUG}/index.html`)).toBe(true);
  });
});
