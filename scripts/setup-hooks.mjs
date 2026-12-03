// Cross-platform replacement for `git config ... 2>/dev/null || true` (cmd.exe cannot run that).
import { execFileSync } from "node:child_process";
try {
  execFileSync("git", ["config", "core.hooksPath", ".githooks"], { stdio: "ignore" });
} catch {
  // not a git checkout (for example a tarball): nothing to do
}
