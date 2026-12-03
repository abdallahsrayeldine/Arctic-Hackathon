// H-A2-001: on Windows without Developer Mode, creating a symlink throws EPERM. The demo-server test did that in
// beforeAll, so the whole file failed and the pre-push gate blocked every push from that laptop.
// The fix must keep the traversal tests running and skip ONLY the symlink assertion, decided at run time
// (a collection-time condition is evaluated before beforeAll has run and never skips).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync("tests/intel/demo-server.test.ts", "utf8");

describe("H-A2-001 symlink setup is permission tolerant", () => {
  it("wraps symlink creation in a try/catch that records the result", () => {
    expect(src).toMatch(/try\s*\{\s*symlinkSync\(/);
    expect(src).toMatch(/catch\s*\{\s*canSymlink\s*=\s*false/);
  });
  it("skips at run time with the test context, not at collection time", () => {
    expect(src).toContain("ctx.skip()");
    expect(src).not.toContain("." + "skipIf(");
  });
  it("still has the symlink assertion and the traversal cases", () => {
    expect(src).toContain("does not follow a symlink out of the build");
    expect(src).toContain('refuses traversal %s');
  });
});
