// Owner: Agent 4. Input validation for repo checks. Values reach a shell only after validation, as single-quoted literals.
const NAME = /^[A-Za-z0-9_.-]+$/;
const SEG = /^[A-Za-z0-9_.-]+$/;

export function parseRepoUrl(url: string): { owner: string; repo: string; url: string } | null {
  if (typeof url !== "string") return null;
  const m = /^https:\/\/github\.com\/([^/]+)\/([^/]+)$/.exec(url);
  if (!m) return null;
  const owner = m[1];
  const repo = m[2].endsWith(".git") ? m[2].slice(0, -4) : m[2];
  if (!NAME.test(owner) || !NAME.test(repo) || owner === "." || owner === ".." || repo === "." || repo === "..") return null;
  if (owner.includes("..") || repo.includes("..")) return null;
  return { owner, repo, url: m[2].endsWith(".git") ? `https://github.com/${owner}/${repo}.git` : `https://github.com/${owner}/${repo}` };
}

export function parseSubdir(s: string): string | null {
  if (typeof s !== "string" || s.length > 100) return null;
  if (s === "") return "";
  const parts = s.split("/");
  for (const p of parts) if (!p || p === "." || p === ".." || !SEG.test(p)) return null;
  return s;
}

const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;

export function buildCheckSetupScript(input: { repoUrl: string; subdir: string }): string {
  const repo = parseRepoUrl(input.repoUrl);
  const subdir = parseSubdir(input.subdir);
  if (!repo) throw new Error("invalid repository url");
  if (subdir === null) throw new Error("invalid subdirectory");
  return [
    "#!/usr/bin/env bash",
    "set -u",
    "cd /home/user",
    `git clone --depth 1 ${q(repo.url)} /home/user/repo || exit 1`,
    "cd /home/user/repo",
    subdir ? `cd ${q(subdir)} || exit 1` : "true",
    "if [ -f package.json ]; then",
    "  npm ci --ignore-scripts || npm install --ignore-scripts",
    "  touch /home/user/has_pkg",
    "  npm audit --json > /home/user/audit.json || true",
    "fi",
    "grep -rEIl --exclude-dir=node_modules --exclude-dir=.git -e '-----BEGIN [A-Z ]*PRIVATE KEY-----' -e 'AKIA[0-9A-Z]{16}' -e 'sk-ant-' -e 'boat_[A-Za-z0-9]{20,}' -e 'keen_[A-Za-z0-9]{20,}' . > /home/user/secrets.txt || true",
    "",
  ].join("\n");
}
