// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { PixelArtCanvas } from "#src/PixelArtCanvas.ts";
import {
  BLACK,
  WHITE
} from "./helpers/colors.ts";
import { createCanvas } from "./helpers/canvas.ts";
import { FakeFrames } from "./helpers/frames.ts";
import { createSelectCanvas } from "./helpers/selection.ts";

// CONSTANTS
const kFlatNormal = [128, 128, 255, 255];
const kGray = [128, 128, 128, 255];

describe("PixelArtCanvas.textureView", () => {
  test("draws the normal map in place of the texture, following edits each frame", (t) => {
    const frames = new FakeFrames(t);
    const { manager, paint, shown } = createCanvas({
      texture: { defaultColor: "#808080" }
    });
    const { normals } = manager.document;
    assert.deepEqual([manager.textureView, shown([0, 0])], ["albedo", kGray]);
    manager.document.enableNormalMap();
    manager.textureView = "normal";
    assert.deepEqual([manager.textureView, shown([0, 0]), normals.retained], ["normal", kFlatNormal, true]);
    paint(WHITE, [3, 3]);
    assert.deepEqual(shown([2, 3]), kFlatNormal);
    frames.run();
    assert.notDeepEqual(shown([2, 3]), kFlatNormal);

    manager.textureSize = { x: 4, y: 4 };
    manager.textureView = "normal";
    frames.run();
    assert.deepEqual([manager.textureView, shown([3, 0])], ["normal", kFlatNormal]);

    manager.textureView = "albedo";
    assert.deepEqual([shown([0, 0]), normals.retained], [kGray, false]);
    manager.textureView = "normal";
    manager.destroy();
    assert.equal(normals.retained, false);
  });

  test("shows a normal map another consumer already computed", () => {
    const { manager, shown } = createCanvas();
    manager.document.enableNormalMap();
    const release = manager.document.normals.retain();
    manager.document.normals.flush();
    manager.textureView = "normal";
    assert.deepEqual(shown([0, 0]), kFlatNormal);
    release();
  });
});

describe("PixelArtCanvas read-only pixels", () => {
  const causes: [string, (manager: PixelArtCanvas, readOnly: boolean) => void][] = [
    ["normal view", (manager, readOnly) => {
      manager.textureView = readOnly ? "normal" : "albedo";
    }],
    ["pixel lock", (manager, readOnly) => {
      manager.pixelsLocked = readOnly;
    }]
  ];

  for (const [name, setReadOnly] of causes) {
    test(`${name} displaces the pixel-writing modes until it ends`, () => {
      const { manager } = createCanvas({ defaultMode: "fill" });
      assert.deepEqual([manager.pixelsReadOnly, manager.unavailableModes.size], [false, 0]);
      setReadOnly(manager, true);
      assert.deepEqual([manager.pixelsReadOnly, manager.mode], [true, "move"]);
      assert.equal(manager.pixelsLocked, name === "pixel lock");
      assert.deepEqual([...manager.unavailableModes], ["paint", "erase", "fill"]);
      manager.mode = "paint";
      assert.equal(manager.mode, "move");
      setReadOnly(manager, false);
      assert.deepEqual([manager.pixelsReadOnly, manager.mode], [false, "fill"]);
      setReadOnly(manager, true);
      manager.mode = "select";
      setReadOnly(manager, false);
      assert.equal(manager.mode, "select");
    });

    test(`${name} drops the selection, and keeps the next one from changing pixels`, async() => {
      const { manager, commands, paint, drag, cells } = createSelectCanvas();
      paint(BLACK, [2, 2]);
      drag([2, 2], [3, 2]);
      await manager.copySelection();
      commands.length = 0;
      setReadOnly(manager, true);
      assert.equal(manager.tools.select.hasSelection, false);
      assert.equal(manager.shortcuts.selectAll(), true);
      drag([2, 2], [3, 2]);
      assert.equal(manager.tools.select.hasSelection, true);
      assert.equal(manager.shortcuts.delete(), false);
      assert.equal(manager.shortcuts.rotate("cw"), false);
      assert.equal(manager.shortcuts.flipHorizontal(), false);
      assert.equal(manager.shortcuts.flipVertical(), false);
      drag([2, 2], [4, 4]);
      assert.deepEqual(await manager.pasteClipboard(), { operation: "paste", code: "paste-failed" });
      assert.deepEqual([cells(BLACK), commands], ["2,2", []]);
    });
  }

  test("last while either cause holds", () => {
    for (const [first, second] of [causes, [...causes].reverse()]) {
      const { manager } = createCanvas();
      first[1](manager, true);
      second[1](manager, true);
      first[1](manager, false);
      assert.equal(manager.pixelsReadOnly, true);
      second[1](manager, false);
      assert.equal(manager.pixelsReadOnly, false);
    }
  });
});
