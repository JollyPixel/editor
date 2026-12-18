// Import Node.js Dependencies
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Import Internal Dependencies
import type { Repository } from "./Repository.ts";
import type { WorkspaceProject } from "./WorkspaceProject.ts";

export class WorkingTree implements Repository {
  readonly files: readonly string[];
  readonly tracked: readonly string[];
  readonly workspaces: readonly WorkspaceProject[];
  readonly #root: string;

  constructor(
    root: string,
    workspaces: Iterable<WorkspaceProject> = []
  ) {
    this.#root = root;
    this.workspaces = [...workspaces];
    this.tracked = this.#list();

    const deleted = new Set(this.#list("--deleted"));
    this.files = [
      ...this.tracked.filter((file) => !deleted.has(file)),
      ...this.#list("--others", "--exclude-standard")
    ];
  }

  read(
    file: string
  ): string | null {
    const absolute = path.join(this.#root, file);

    return fs.existsSync(absolute) ?
      fs.readFileSync(absolute, "utf8").replaceAll("\r\n", "\n") :
      null;
  }

  entries(
    directory: string
  ): ReadonlySet<string> | null {
    const absolute = path.join(this.#root, directory);

    return fs.existsSync(absolute) ? new Set(fs.readdirSync(absolute)) : null;
  }

  #list(
    ...selection: string[]
  ): string[] {
    const output = execFileSync("git", ["ls-files", "-z", "--deduplicate", ...selection], {
      cwd: this.#root,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024
    });

    return output.split("\0").filter(Boolean);
  }
}
