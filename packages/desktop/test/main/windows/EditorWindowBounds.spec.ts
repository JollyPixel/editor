// Import Node.js Dependencies
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {
  describe,
  it,
  type TestContext
} from "node:test";

// Import Internal Dependencies
import { EditorWindowBounds } from "../../../src/main/windows/EditorWindowBounds.ts";
import { tempDir } from "../../helpers/tempDir.ts";

// CONSTANTS
const kBounds = {
  x: 1500,
  y: 100,
  width: 800,
  height: 600
};
const kLeftScreen = {
  x: 0,
  y: 0,
  width: 1920,
  height: 1040
};
const kRightScreen = {
  x: 1920,
  y: 0,
  width: 1920,
  height: 1040
};

async function boundsFile(
  t: TestContext
): Promise<string> {
  return path.join(await tempDir(t, "desktop-bounds-"), "editor-window.json");
}

describe("EditorWindowBounds", () => {
  it("places the next window where the last one closed, across a restart", async(t) => {
    const file = await boundsFile(t);
    await new EditorWindowBounds(file).remember(kBounds);

    const restarted = new EditorWindowBounds(file);
    await restarted.load();

    assert.deepEqual(restarted.placement([kLeftScreen]), kBounds);
  });

  it("keeps only the size once no screen shows the window's title bar", async(t) => {
    const bounds = new EditorWindowBounds(await boundsFile(t));
    await bounds.remember({
      ...kBounds,
      x: 3000
    });

    assert.deepEqual(bounds.placement([kLeftScreen]), {
      width: 800,
      height: 600
    });
    assert.equal(bounds.placement([kLeftScreen, kRightScreen]).x, 3000);
  });

  it("places nothing from a missing or unreadable file", async(t) => {
    const file = await boundsFile(t);
    const missing = new EditorWindowBounds(file);
    await missing.load();
    await fs.writeFile(file, "{ \"bounds\": [] }");
    const unreadable = new EditorWindowBounds(file);
    await unreadable.load();

    assert.deepEqual(missing.placement([kLeftScreen]), {});
    assert.deepEqual(unreadable.placement([kLeftScreen]), {});
  });
});
