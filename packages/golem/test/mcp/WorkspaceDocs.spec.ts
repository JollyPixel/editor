// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { WorkspaceDocs } from "#src/mcp/WorkspaceDocs.ts";
import { tempDir } from "../helpers/tempDir.ts";

describe("WorkspaceDocs", () => {
  test("lists the docs of installed packages, which have no assets or editors folder", async(t) => {
    const root = await tempDir(t, "golem-docs-");
    const workspace = path.join(root, "asset.scene");
    const docsDir = path.join(workspace, "docs");
    await fs.mkdir(docsDir, { recursive: true });
    await fs.writeFile(
      path.join(workspace, "package.json"),
      JSON.stringify({ name: "@jolly-pixel/asset.scene" })
    );
    await fs.writeFile(path.join(docsDir, "Golem.md"), "# Scene");
    const docs = new WorkspaceDocs(root);

    assert.deepEqual([...docs.list()], [
      {
        workspace: "asset.scene",
        file: "Golem.md"
      }
    ]);
    assert.equal(docs.read({
      workspace: "asset.scene",
      file: "Golem.md"
    }), "# Scene");
  });
});
