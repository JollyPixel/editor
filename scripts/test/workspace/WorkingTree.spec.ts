// Import Node.js Dependencies
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  after,
  before,
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { WorkingTree } from "../../workspace/WorkingTree.ts";

// CONSTANTS
const kRoot = fs.mkdtempSync(path.join(os.tmpdir(), "working-tree-"));

function write(
  file: string,
  content = ""
): void {
  fs.mkdirSync(path.dirname(path.join(kRoot, file)), { recursive: true });
  fs.writeFileSync(path.join(kRoot, file), content);
}

describe("WorkingTree", () => {
  before(() => {
    write(".gitignore", "dist/\n");
    write("src/Dock.spec.ts");
    write("README.md", "# Title\r\n\r\nText\r\n");
    execFileSync("git", ["init", "--quiet"], { cwd: kRoot });
    execFileSync("git", ["-c", "core.safecrlf=false", "add", "."], { cwd: kRoot });

    fs.mkdirSync(path.join(kRoot, "test"));
    fs.renameSync(path.join(kRoot, "src/Dock.spec.ts"), path.join(kRoot, "test/Dock.spec.ts"));
    write("dist/index.js");
  });

  after(() => {
    fs.rmSync(kRoot, { recursive: true });
  });

  it("lists the files on disk before they are staged, without the moved or ignored ones", () => {
    const tree = new WorkingTree(kRoot);

    assert.deepEqual([...tree.files].sort(), [".gitignore", "README.md", "test/Dock.spec.ts"]);
  });

  it("keeps the paths git tracks apart", () => {
    const tree = new WorkingTree(kRoot);

    assert.deepEqual([...tree.tracked].sort(), [".gitignore", "README.md", "src/Dock.spec.ts"]);
  });

  it("reads text with LF line endings, and null for a missing file", () => {
    const tree = new WorkingTree(kRoot);

    assert.equal(tree.read("README.md"), "# Title\n\nText\n");
    assert.equal(tree.read("src/Dock.spec.ts"), null);
  });

  it("lists a directory's entries, and null for a missing one", () => {
    const tree = new WorkingTree(kRoot);

    assert.deepEqual([...tree.entries("test") ?? []], ["Dock.spec.ts"]);
    assert.ok(tree.entries("")?.has("README.md"));
    assert.equal(tree.entries("missing"), null);
  });
});
