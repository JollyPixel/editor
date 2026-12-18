// Import Node.js Dependencies
import { execFileSync } from "node:child_process";

// Import Internal Dependencies
import { ROOT_DIR } from "./root.ts";

export interface RepositoryFilesOptions {
  untracked?: boolean;
}

export function repositoryFiles(
  options: RepositoryFilesOptions = {}
): string[] {
  const { untracked = false } = options;
  const selection = untracked ? ["--cached", "--others", "--exclude-standard"] : [];

  return execFileSync("git", ["ls-files", "-z", ...selection], {
    cwd: ROOT_DIR,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024
  })
    .split("\0")
    .filter(Boolean);
}
