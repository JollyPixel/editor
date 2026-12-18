// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { TestFiles } from "../../checks/TestFiles.ts";
import { ROOT_DIR } from "../../workspace/root.ts";
import {
  WorkspaceProject,
  type PackageManifest
} from "../../workspace/WorkspaceProject.ts";
import { MemoryRepository } from "../helpers/MemoryRepository.ts";

function collectProblems(
  files: string[],
  manifest: Omit<PackageManifest, "name">
): string[] {
  const repository = new MemoryRepository({
    files: Object.fromEntries(files.map((file) => [file, ""])),
    workspaces: [
      new WorkspaceProject(path.join(ROOT_DIR, "packages", "ui"), {
        name: "@jolly-pixel/ui",
        ...manifest
      })
    ]
  });

  return [...new TestFiles(repository).problems()];
}

describe("TestFiles", () => {
  it("accepts tests under test/ and the repository's runners", () => {
    const problems = collectProblems(
      ["packages/ui/test/Dock.spec.ts", "packages/ui/test/e2e/dock.e2e.ts", "scripts/test/a.spec.ts"],
      { devDependencies: { "happy-dom": "1", tstyche: "1" } }
    );

    assert.deepEqual(problems, []);
  });

  it("reports tests outside test/ and foreign runners", () => {
    const problems = collectProblems(
      ["packages/ui/src/Dock.spec.ts", "packages/ui/types/dock.tst.ts"],
      { dependencies: { jsdom: "1" }, devDependencies: { tsd: "1" } }
    );

    assert.deepEqual(problems, [
      "tests: move \"packages/ui/src/Dock.spec.ts\" under its workspace's test/ directory",
      "tests: move \"packages/ui/types/dock.tst.ts\" under its workspace's test/ directory",
      "tests: packages/ui depends on jsdom; use happy-dom instead",
      "tests: packages/ui depends on tsd; use tstyche instead"
    ]);
  });
});
