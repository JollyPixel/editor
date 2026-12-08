// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { PixelArtCanvas } from "#src/PixelArtCanvas.ts";
import type { SelectionRect } from "#src/types.ts";
import { LocalHistory } from "./helpers/history/LocalHistory.ts";
import {
  context2d,
  readPixel
} from "./fixtures/canvas.ts";
import { mouseEvent } from "./helpers/events.ts";
import {
  canvasPlaceSelection,
  makeRasterClipboard,
  withBitmapSource
} from "./helpers/select-canvas/clipboard.ts";
import { createSelectCanvas } from "./helpers/select-canvas/manager.ts";

// CONSTANTS
const kWhite = [255, 255, 255, 255];
const kPasted = [12, 34, 56, 255];
const kPastedRect = {
  x: 4,
  y: 4,
  width: 1,
  height: 1
};
const kDrawnRect = {
  x: 1,
  y: 1,
  width: 4,
  height: 4
};

function createPasteCanvas(): PixelArtCanvas {
  return createSelectCanvas({
    clipboard: makeRasterClipboard(),
    history: new LocalHistory()
  });
}

async function pasteAt(
  manager: PixelArtCanvas,
  clientX: number,
  clientY: number
): Promise<void> {
  const source = document.createElement("canvas");
  source.width = 1;
  source.height = 1;
  context2d(source).fillStyle = "rgba(12, 34, 56, 1)";
  context2d(source).fillRect(0, 0, 1, 1);

  manager.canvas().dispatchEvent(mouseEvent("mousemove", clientX, clientY));
  await withBitmapSource(source, () => manager.pasteClipboard());
}

function pixelCenter(
  pixel: number
): number {
  return 86 + (pixel * 4);
}

function dragClient(
  manager: PixelArtCanvas,
  from: number,
  to: number
): void {
  const canvas = manager.canvas();
  canvas.dispatchEvent(mouseEvent("mousedown", from, from));
  canvas.dispatchEvent(mouseEvent("mousemove", to, to));
  canvas.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
}

function drag(
  manager: PixelArtCanvas,
  fromPixel: number,
  toPixel: number
): void {
  dragClient(manager, pixelCenter(fromPixel), pixelCenter(toPixel));
}

function moveDrawnSelection(
  manager: PixelArtCanvas
): void {
  manager.commitPixels([{ x: 2, y: 2 }]);
  manager.mode = "select";
  drag(manager, 1, 4);
  dragClient(manager, 96, 104);
}

function selectedRect(
  manager: PixelArtCanvas
): SelectionRect | null {
  const presence = manager.selectionPresence?.toJSON();

  return presence?.phase === "selected" ? presence.rect : null;
}

describe("PixelArtCanvas — undo/redo of a pasted selection", () => {
  test("undoing a moved paste removes its pixels and clears the selection", async() => {
    const manager = createPasteCanvas();

    await pasteAt(manager, 92, 92);
    drag(manager, 2, 4);
    assert.deepStrictEqual(readPixel(manager.texture, { x: 4, y: 4 }, 8), kPasted);

    manager.shortcuts.undo();
    assert.deepStrictEqual(readPixel(manager.texture, { x: 4, y: 4 }, 8), kWhite);
    assert.deepStrictEqual(
      readPixel(manager.texture, { x: 2, y: 2 }, 8),
      kWhite,
      "the paste never touched its first position"
    );
    assert.strictEqual(manager.tools.select.hasSelection, false);

    manager.shortcuts.redo();
    assert.deepStrictEqual(readPixel(manager.texture, { x: 4, y: 4 }, 8), kPasted);
    assert.deepStrictEqual(
      selectedRect(manager),
      kPastedRect,
      "redo selects the pasted pixels"
    );
    manager.destroy();
  });

  test("undoing a paste dropped in place removes its pixels and clears the selection", async() => {
    const manager = createPasteCanvas();

    await pasteAt(manager, 92, 92);
    canvasPlaceSelection(manager.canvas(), 92, 92);
    assert.deepStrictEqual(readPixel(manager.texture, { x: 2, y: 2 }, 8), kPasted);

    manager.shortcuts.undo();
    assert.deepStrictEqual(readPixel(manager.texture, { x: 2, y: 2 }, 8), kWhite);
    assert.strictEqual(manager.tools.select.hasSelection, false);
    manager.destroy();
  });

  test("undoing a later move of a paste brings back the selection with its pixels", async() => {
    const manager = createPasteCanvas();

    await pasteAt(manager, 92, 92);
    drag(manager, 2, 4);
    drag(manager, 4, 6);
    assert.deepStrictEqual(readPixel(manager.texture, { x: 6, y: 6 }, 8), kPasted);

    manager.shortcuts.undo();
    assert.deepStrictEqual(readPixel(manager.texture, { x: 6, y: 6 }, 8), kWhite);
    assert.deepStrictEqual(readPixel(manager.texture, { x: 4, y: 4 }, 8), kPasted);
    assert.deepStrictEqual(selectedRect(manager), kPastedRect);

    manager.shortcuts.undo();
    assert.deepStrictEqual(readPixel(manager.texture, { x: 4, y: 4 }, 8), kWhite);
    assert.strictEqual(manager.tools.select.hasSelection, false);
    manager.destroy();
  });

  test("undoing the move of a drawn selection still brings it back with its pixels", () => {
    const manager = createPasteCanvas();

    moveDrawnSelection(manager);

    manager.shortcuts.undo();
    assert.deepStrictEqual(selectedRect(manager), kDrawnRect);
    assert.deepStrictEqual(
      readPixel(manager.texture, { x: 2, y: 2 }, 8),
      [0, 0, 0, 255],
      "the drawn pixel is back inside the selection"
    );
    manager.destroy();
  });

  test("an undo while a paste floats replaces the paste with the restored selection", async() => {
    const manager = createPasteCanvas();

    moveDrawnSelection(manager);
    await pasteAt(manager, 108, 108);
    assert.strictEqual(manager.tools.select.isFloating, true);

    manager.shortcuts.undo();
    assert.strictEqual(manager.tools.select.isFloating, false);
    assert.deepStrictEqual(selectedRect(manager), kDrawnRect);

    manager.mode = "paint";
    assert.deepStrictEqual(
      readPixel(manager.texture, { x: 6, y: 6 }, 8),
      kWhite,
      "the dropped paste is not deposited later"
    );
    manager.destroy();
  });
});
