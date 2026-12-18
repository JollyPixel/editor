// Import Node.js Dependencies
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Import Internal Dependencies
import { ROOT_DIR } from "../workspace/root.ts";
import { WorkspaceGraph } from "../workspace/WorkspaceGraph.ts";
import type { WorkspaceProject } from "../workspace/WorkspaceProject.ts";
import { PnpmLockfile } from "./PnpmLockfile.ts";

// CONSTANTS
const kLockfile = "pnpm-lock.yaml";
const kSharedPaths = [
  "package.json",
  ".npmrc",
  "pnpm-workspace.yaml",
  "tsconfig.json",
  "tsconfig/",
  ".github/actions/",
  ".github/workflows/node.js.yml",
  "scripts/build/",
  "scripts/ci/",
  "scripts/workspace/"
];
const kLocalPatterns = [
  "packages/**/test/**",
  "packages/**/docs/**"
];
const kDocsSite = "docs/";
const kDocsPatterns = [
  "packages/**/*.md",
  "packages/**/docs/**",
  "scripts/typecheck/**"
];

export interface E2ESuite {
  name: string;
  filter: string;
  artifactPath: string;
}

export class AffectedWorkspaces {
  static since(
    base: string | undefined,
    workspaces: Iterable<WorkspaceProject>
  ): AffectedWorkspaces {
    const commit = base === undefined || base === "" ? null : AffectedWorkspaces.#commit(base);
    if (commit === null) {
      return AffectedWorkspaces.everything(workspaces);
    }

    const files = AffectedWorkspaces.#git(["diff", "--name-only", "--no-renames", "-z", commit])
      .split("\0")
      .filter(Boolean);
    if (!files.includes(kLockfile)) {
      return AffectedWorkspaces.changed(workspaces, files);
    }

    const lockfile = PnpmLockfile.parse(
      fs.readFileSync(path.join(ROOT_DIR, kLockfile), "utf8")
    );

    return AffectedWorkspaces.changed(
      workspaces,
      files,
      lockfile.importersChangedSince(
        PnpmLockfile.parse(AffectedWorkspaces.#git(["show", `${commit}:${kLockfile}`]))
      )
    );
  }

  static everything(
    workspaces: Iterable<WorkspaceProject>
  ): AffectedWorkspaces {
    const all = [...workspaces];

    return new AffectedWorkspaces(new WorkspaceGraph(all).mostDependentFirst(all), true);
  }

  static changed(
    workspaces: Iterable<WorkspaceProject>,
    files: readonly string[],
    lockfileImporters: ReadonlySet<string> | null = new Set()
  ): AffectedWorkspaces {
    const all = [...workspaces];
    const graph = new WorkspaceGraph(all);
    const shared = files.some((file) => kSharedPaths.some(
      (entry) => (entry.endsWith("/") ? file.startsWith(entry) : file === entry)
    ));
    const docs = shared || files.some(
      (file) => file.startsWith(kDocsSite) || AffectedWorkspaces.#matches(file, kDocsPatterns)
    );
    if (shared || lockfileImporters === null) {
      return new AffectedWorkspaces(graph.mostDependentFirst(all), docs);
    }

    const changed = new Set<string>();
    const propagating = new Set<string>();
    for (const { manifest, relativePath } of all) {
      const own = files.filter((file) => file.startsWith(`${relativePath}/`));
      const relocked = lockfileImporters.has(relativePath);
      if (own.length > 0 || relocked) {
        changed.add(manifest.name);
      }
      if (relocked || own.some((file) => !AffectedWorkspaces.#matches(file, kLocalPatterns))) {
        propagating.add(manifest.name);
      }
    }
    const affected = all.filter(
      ({ manifest }) => changed.has(manifest.name) ||
        [...graph.dependencies(manifest.name)].some((name) => propagating.has(name))
    );

    return new AffectedWorkspaces(graph.mostDependentFirst(affected), docs);
  }

  static #git(
    args: string[]
  ): string {
    return execFileSync("git", args, {
      cwd: ROOT_DIR,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024
    });
  }

  static #commit(
    ref: string
  ): string | null {
    try {
      return AffectedWorkspaces.#git(
        ["rev-parse", "--verify", "--quiet", "--end-of-options", `${ref}^{commit}`]
      ).trim();
    }
    catch {
      return null;
    }
  }

  static #matches(
    file: string,
    patterns: readonly string[]
  ): boolean {
    return patterns.some((pattern) => path.posix.matchesGlob(file, pattern));
  }

  readonly projects: readonly WorkspaceProject[];
  readonly docs: boolean;

  private constructor(
    projects: readonly WorkspaceProject[],
    docs: boolean
  ) {
    this.projects = projects;
    this.docs = docs;
  }

  e2eSuites(
    skipped: Iterable<string> = []
  ): E2ESuite[] {
    const ignored = new Set(skipped);

    return this.projects
      .filter(({ manifest }) => manifest.scripts?.["test:e2e"] !== undefined && !ignored.has(manifest.name))
      .map(({ manifest, relativePath }) => {
        return {
          name: path.posix.basename(relativePath),
          filter: manifest.name,
          artifactPath: `${relativePath}/test-results`
        };
      });
  }
}
