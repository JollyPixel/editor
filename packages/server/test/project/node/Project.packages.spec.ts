// Import Node.js Dependencies
import {
  after,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

// Import Internal Dependencies
import { Project } from "#src/project/node/Project.ts";
import {
  createTempDir,
  removeTempDir
} from "../../helpers/tempDir.ts";

describe("Project.addPackages", () => {
  const roots: string[] = [];

  after(async() => {
    await Promise.all(roots.map((root) => removeTempDir(root)));
  });

  test("leaves the project file alone when a package does not load", async() => {
    const root = await createTempDir("studio-project-");
    roots.push(root);
    const project = await Project.open(root);
    const before = await fs.readFile(project.file.path, "utf8");

    await assert.rejects(project.addPackages({
      editors: ["editor-b"],
      kinds: []
    }), /Cannot locate the package "editor-b"/);

    assert.equal(await fs.readFile(project.file.path, "utf8"), before);
    assert.deepEqual(project.packages.editors, []);
  });
});
