// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { planLibraryBuild } from "../../build/planLibraryBuild.ts";
import { WorkspaceProject } from "../../workspace/WorkspaceProject.ts";

// CONSTANTS
const kTsc = "tsc -b";
const kTscThenCopy = "tsc -b && node scripts/copy.ts";

function project(
  name: string,
  build: string | undefined,
  dependencies: string[] = []
): WorkspaceProject {
  return new WorkspaceProject(path.resolve(name), {
    name,
    scripts: build === undefined ? {} : { build },
    dependencies: Object.fromEntries(dependencies.map((dependency) => [dependency, "workspace:*"]))
  });
}

function waves(
  projects: WorkspaceProject[]
): string[][] {
  return planLibraryBuild(projects).map(
    ({ directories }) => directories.map((directory) => path.basename(directory))
  );
}

describe("planLibraryBuild", () => {
  it("compiles every library in one wave when no build has a post-build step", () => {
    assert.deepEqual(waves([
      project("utils", kTsc),
      project("ui", kTsc, ["utils"])
    ]), [["utils", "ui"]]);
  });

  it("runs a post-build step before the libraries that depend on it, directly or not", () => {
    const plan = [
      project("scripting", kTscThenCopy),
      project("runtime", kTsc, ["scripting"]),
      project("backend", kTscThenCopy, ["runtime"]),
      project("studio", kTsc, ["backend"]),
      project("utils", kTsc)
    ];

    assert.deepEqual(waves(plan), [["scripting", "utils"], ["runtime", "backend"], ["studio"]]);
    assert.deepEqual(planLibraryBuild(plan)[0].postBuilds, [
      {
        command: "node scripts/copy.ts",
        directory: path.resolve("scripting")
      }
    ]);
  });

  it("orders libraries through a workspace that is not one", () => {
    assert.deepEqual(waves([
      project("scripting", kTscThenCopy),
      project("app", "vite build", ["scripting"]),
      project("tools", kTsc, ["app"])
    ]), [["scripting"], ["tools"]]);
  });

  it("accepts the repository's explicit TypeScript 7 path, and skips other builds", () => {
    assert.deepEqual(waves([
      project("scripting", "node ../../node_modules/typescript7/bin/tsc -b && node scripts/bundle.ts"),
      project("studio", "vite build"),
      project("bench", undefined)
    ]), [["scripting"]]);
  });

  it("refuses a tsc build it would otherwise skip", () => {
    assert.throws(
      () => planLibraryBuild([project("ui", "rimraf dist && tsc -b")]),
      /^Error: ui: write its build script as "tsc -b"/
    );
  });

  it("refuses a dependency cycle through a post-build step", () => {
    assert.throws(
      () => planLibraryBuild([
        project("left", kTscThenCopy, ["right"]),
        project("right", kTsc, ["left"])
      ]),
      { message: "dependency cycle through a post-build step: left, right" }
    );
  });
});
