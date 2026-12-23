// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { planLibraryBuild } from "../../build/planLibraryBuild.ts";
import { WorkspaceProject } from "../../workspace/WorkspaceProject.ts";

// CONSTANTS
const kTsrs = "tsrs -b";
const kTsrsThenCopy = "tsrs -b && node scripts/copy.ts";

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
      project("utils", kTsrs),
      project("ui", kTsrs, ["utils"])
    ]), [["utils", "ui"]]);
  });

  it("runs a post-build step before the libraries that depend on it, directly or not", () => {
    const plan = [
      project("scripting", kTsrsThenCopy),
      project("runtime", kTsrs, ["scripting"]),
      project("backend", kTsrsThenCopy, ["runtime"]),
      project("studio", kTsrs, ["backend"]),
      project("utils", kTsrs)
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
      project("scripting", kTsrsThenCopy),
      project("app", "vite build", ["scripting"]),
      project("tools", kTsrs, ["app"])
    ]), [["scripting"], ["tools"]]);
  });

  it("compiles only the workspaces built with tsrs", () => {
    assert.deepEqual(waves([
      project("scripting", "tsrs -b && node scripts/bundle.ts"),
      project("studio", "vite build"),
      project("bench", undefined)
    ]), [["scripting"]]);
  });

  it("refuses a compiler build it would otherwise skip", () => {
    for (const build of ["tsc -b", "rimraf dist && tsrs -b"]) {
      assert.throws(
        () => planLibraryBuild([project("ui", build)]),
        /^Error: ui: write its build script as "tsrs -b"/,
        build
      );
    }
  });

  it("refuses a dependency cycle through a post-build step", () => {
    assert.throws(
      () => planLibraryBuild([
        project("left", kTsrsThenCopy, ["right"]),
        project("right", kTsrs, ["left"])
      ]),
      { message: "dependency cycle through a post-build step: left, right" }
    );
  });
});
