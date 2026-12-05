// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { TestFiles } from "../../conventions/TestFiles.ts";

describe("TestFiles", () => {
  it("accepts tests under test/ and the repository's runners", () => {
    const problems = new TestFiles(
      ["packages/ui/test/Dock.spec.ts", "packages/ui/test/e2e/dock.e2e.ts", "scripts/test/a.spec.ts"],
      [{ directory: "packages/ui", manifest: { devDependencies: { "happy-dom": "1", tstyche: "1" } } }]
    ).problems();

    assert.deepEqual([...problems], []);
  });

  it("reports tests outside test/ and foreign runners", () => {
    const problems = new TestFiles(
      ["packages/ui/src/Dock.spec.ts", "packages/ui/types/dock.tst.ts"],
      [{
        directory: "packages/ui",
        manifest: { dependencies: { jsdom: "1" }, devDependencies: { tsd: "1" } }
      }]
    ).problems();

    assert.deepEqual([...problems], [
      "tests: move \"packages/ui/src/Dock.spec.ts\" under its workspace's test/ directory",
      "tests: move \"packages/ui/types/dock.tst.ts\" under its workspace's test/ directory",
      "tests: packages/ui depends on jsdom; use happy-dom instead",
      "tests: packages/ui depends on tsd; use tstyche instead"
    ]);
  });
});
