// Import Node.js Dependencies
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { WorkspaceDocs } from "#src/mcp/WorkspaceDocs.ts";

test("WorkspaceDocs serves the Markdown of installed packages, and nothing outside docs/", async(t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "golem-docs-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const [folder, name] of [["asset.scene", "@jolly-pixel/asset.scene"], ["other", "other"]]) {
    await fs.mkdir(path.join(root, folder, "docs"), { recursive: true });
    await fs.writeFile(path.join(root, folder, "package.json"), JSON.stringify({ name }));
    for (const file of ["README.md", "docs/Golem.md", "docs/logo.svg"]) {
      await fs.writeFile(path.join(root, folder, file), `# ${file}`);
    }
  }
  const docs = new WorkspaceDocs(root);

  assert.deepEqual([...docs.list()], [{ workspace: "asset.scene", file: "Golem.md" }]);
  assert.equal(docs.read({ workspace: "asset.scene", file: "Golem.md" }), "# docs/Golem.md");
  for (const [workspace, file] of [
    ["other", "Golem.md"],
    ["asset.scene", "../README.md"],
    ["asset.scene", path.join(root, "asset.scene", "README.md")],
    ["asset.scene", "logo.svg"],
    ["asset.scene", "Missing.md"]
  ]) {
    assert.equal(docs.read({ workspace, file }), null, file);
  }
});
