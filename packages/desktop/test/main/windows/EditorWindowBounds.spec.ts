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
const kMap = "jolly-editor:map";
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
    await new EditorWindowBounds(file).remember(kBounds, kMap);

    const restarted = new EditorWindowBounds(file);
    await restarted.load();

    assert.deepEqual(restarted.placement([kLeftScreen], kMap), kBounds);
  });

  it("keeps only the size once no screen shows the window's title bar", async(t) => {
    const bounds = new EditorWindowBounds(await boundsFile(t));
    await bounds.remember({
      ...kBounds,
      x: 3000
    }, kMap);

    assert.deepEqual(bounds.placement([kLeftScreen], kMap), {
      width: 800,
      height: 600
    });
    assert.equal(bounds.placement([kLeftScreen, kRightScreen], kMap).x, 3000);
  });

  it("places each named window where it closed, and a new one where the last closed", async(t) => {
    const file = await boundsFile(t);
    const bounds = new EditorWindowBounds(file);
    await bounds.remember(kBounds, kMap);
    await bounds.remember({
      ...kBounds,
      x: 200
    }, "jolly-editor:script");

    const restarted = new EditorWindowBounds(file);
    await restarted.load();

    assert.equal(restarted.placement([kLeftScreen], kMap).x, 1500);
    assert.equal(restarted.placement([kLeftScreen], "jolly-editor:script").x, 200);
    assert.equal(restarted.placement([kLeftScreen], "jolly-editor:scene").x, 200);
  });

  it("forgets the window that closed longest ago past 64 names", async(t) => {
    const bounds = new EditorWindowBounds(await boundsFile(t));
    for (let index = 0; index <= 64; index++) {
      await bounds.remember({
        ...kBounds,
        x: index
      }, `jolly-editor:${index}`);
    }
    await bounds.remember(kBounds, "jolly-editor:last");

    assert.equal(bounds.placement([kLeftScreen], "jolly-editor:0").x, kBounds.x);
    assert.equal(bounds.placement([kLeftScreen], "jolly-editor:1").x, kBounds.x);
    assert.equal(bounds.placement([kLeftScreen], "jolly-editor:2").x, 2);
  });

  it("reads the single bounds an older app saved", async(t) => {
    const file = await boundsFile(t);
    await fs.writeFile(file, JSON.stringify({
      version: 1,
      bounds: kBounds
    }));
    const bounds = new EditorWindowBounds(file);
    await bounds.load();

    assert.deepEqual(bounds.placement([kLeftScreen], kMap), kBounds);
  });

  it("places nothing from a missing or unreadable file", async(t) => {
    const file = await boundsFile(t);
    const missing = new EditorWindowBounds(file);
    await missing.load();
    await fs.writeFile(file, "{ \"bounds\": [] }");
    const unreadable = new EditorWindowBounds(file);
    await unreadable.load();

    assert.deepEqual(missing.placement([kLeftScreen], kMap), {});
    assert.deepEqual(unreadable.placement([kLeftScreen], kMap), {});
  });
});
