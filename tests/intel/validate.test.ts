import { describe, it, expect } from "vitest";
import { parseRepoUrl, parseSubdir, buildCheckSetupScript } from "../../src/sandbox/validate";

describe("parseRepoUrl", () => {
  it("accepts plain and .git github urls", () => {
    expect(parseRepoUrl("https://github.com/foo/bar")).toEqual({ owner: "foo", repo: "bar", url: "https://github.com/foo/bar" });
    expect(parseRepoUrl("https://github.com/foo/bar.git")?.repo).toBe("bar");
  });
  const hostile = [
    "http://", "http://github.com/a/b", "https://evil.com/a/b", "https://github.com/a/b/../c", "https://github.com/a/b/c",
    "https://github.com/a/b;rm -rf /", "https://github.com/a/$(id)", "https://github.com/a/b\nx", "https://github.com/a/b'x",
    'https://github.com/a/b"x', "https://github.com/a/b?x=1", "https://github.com/a/b#x", "https://u:p@github.com/a/b",
    "https://github.com/../b", "https://github.com/a", "https://github.com.evil.com/a/b", "https://github.com/a/b`id`",
  ];
  for (const h of hostile) it(`rejects ${JSON.stringify(h)}`, () => expect(parseRepoUrl(h)).toBeNull());
});

describe("parseSubdir", () => {
  it("accepts empty and nested", () => {
    expect(parseSubdir("")).toBe("");
    expect(parseSubdir("a/b-c/d.e")).toBe("a/b-c/d.e");
  });
  for (const h of ["..", "../x", "/etc", "a;b", "$(id)", "a b", "a\\b", "a//b", "a/", "a/../b", "x".repeat(101), "a\nb"])
    it(`rejects ${JSON.stringify(h)}`, () => expect(parseSubdir(h)).toBeNull());
});

describe("buildCheckSetupScript", () => {
  it("quotes values and has required steps", () => {
    const s = buildCheckSetupScript({ repoUrl: "https://github.com/foo/bar", subdir: "pkg/x" });
    expect(s).toContain("git clone --depth 1 'https://github.com/foo/bar'");
    expect(s).toContain("'pkg/x'");
    expect(s).toContain("npm ci --ignore-scripts || npm install --ignore-scripts");
    expect(s).toContain("/home/user/audit.json");
    expect(s).toContain("/home/user/secrets.txt");
    expect(s).toContain("AKIA[0-9A-Z]{16}");
  });
  it("throws on hostile input, never emitting it", () => {
    expect(() => buildCheckSetupScript({ repoUrl: "https://github.com/a/b;id", subdir: "" })).toThrow();
    expect(() => buildCheckSetupScript({ repoUrl: "https://github.com/a/b", subdir: "$(id)" })).toThrow();
    try { buildCheckSetupScript({ repoUrl: "https://github.com/a/b;id", subdir: "" }); } catch (e) { expect(String(e)).not.toContain(";id"); }
  });
});
