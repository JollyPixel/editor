// Import Node.js Dependencies
import path from "node:path";

// Import Internal Dependencies
import type { Repository } from "../workspace/Repository.ts";
import type { WorkspaceProject } from "../workspace/WorkspaceProject.ts";

// CONSTANTS
const kSubpathSegment = /^[a-z][a-z0-9-]*$/;

interface ConditionalTarget {
  types: string;
  default: string;
}

export class ExportsManifest {
  static* #subpathProblems(
    subpath: string
  ): IterableIterator<string> {
    if (subpath === ".") {
      return;
    }

    const [dot, ...segments] = subpath.split("/");
    const folder = segments.at(-1) === "*" ? segments.slice(0, -1) : segments;
    if (dot !== "." || segments.length === 0) {
      yield `"${subpath}" must start with "./"`;
    }
    else if (
      folder.length === 0 ||
      !folder.every((segment) => kSubpathSegment.test(segment))
    ) {
      yield `"${subpath}" must use lowercase names with no extension, or end with a folder "/*"`;
    }
  }

  static #isConditionalTarget(
    target: unknown
  ): target is ConditionalTarget {
    return typeof target === "object" &&
      target !== null &&
      Object.keys(target).length === 2 &&
      "types" in target &&
      typeof target.types === "string" &&
      "default" in target &&
      typeof target.default === "string";
  }

  readonly #repository: Repository;

  constructor(
    repository: Repository
  ) {
    this.#repository = repository;
  }

  * problems(): IterableIterator<string> {
    for (const project of this.#repository.workspaces) {
      for (const problem of this.#manifestProblems(project)) {
        yield `${project.manifest.name}: ${problem}`;
      }
    }
  }

  * #manifestProblems(
    project: WorkspaceProject
  ): IterableIterator<string> {
    const { manifest } = project;
    if (manifest.exports === undefined) {
      if (manifest.private !== true) {
        yield "published packages must declare \"exports\"";
      }

      return;
    }

    if (manifest.main !== undefined || manifest.types !== undefined) {
      yield "drop \"main\" and \"types\" in favor of \"exports\"";
    }
    if (!Object.hasOwn(manifest.exports, ".")) {
      yield "\"exports\" must declare \".\"";
    }
    for (const [subpath, target] of Object.entries(manifest.exports)) {
      yield* ExportsManifest.#subpathProblems(subpath);
      yield* this.#targetProblems(project, subpath, target);
    }
  }

  * #targetProblems(
    project: WorkspaceProject,
    subpath: string,
    target: unknown
  ): IterableIterator<string> {
    if (typeof target === "string") {
      if (!target.startsWith("./src/") || !target.endsWith(".ts") || !this.#exists(project, target)) {
        yield `"${subpath}" string target must be an existing ./src/*.ts file`;
      }

      return;
    }
    if (!ExportsManifest.#isConditionalTarget(target)) {
      yield `"${subpath}" target must be { types, default }`;

      return;
    }

    if (Object.keys(target)[0] !== "types") {
      yield `"${subpath}" must list "types" before "default"`;
    }
    if (target.types !== target.default.replace(/\.js$/, ".d.ts")) {
      yield `"${subpath}" types must mirror its default target`;
    }

    const source = target.default.startsWith("./dist/") ?
      target.default.replace("./dist/", "./src/").replace(/\.js$/, ".ts") :
      target.default;
    const folder = subpath.endsWith("/*") ? subpath.slice(1, -1) : null;
    if (folder !== null && !target.default.endsWith(`${folder}*.js`)) {
      yield `"${subpath}" must target its own "${folder.slice(1, -1)}" folder`;
    }
    if (!this.#exists(project, folder === null ? source : path.posix.dirname(source))) {
      yield `"${subpath}" has no source file for ${target.default}`;
    }
  }

  #exists(
    project: WorkspaceProject,
    target: string
  ): boolean {
    const { dir, base } = path.posix.parse(path.posix.join(project.relativePath, target));

    return this.#repository.entries(dir)?.has(base) ?? false;
  }
}
