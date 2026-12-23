// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FloatingSelection,
  type FloatingSelectionOptions
} from "#src/rendering/compositing/FloatingSelection.ts";
import type { RGBA8 } from "#src/types.ts";
import {
  canvasPixels,
  context2d,
  readPixel
} from "../../fixtures/canvas.ts";
import { makeCanvas } from "../../helpers/dom.ts";
import {
  BLUE,
  ERASE_COLOR,
  GREEN,
  RED,
  rgba,
  TRANSPARENT
} from "../../helpers/colors.ts";
import { makeRect } from "../../helpers/uv/map.ts";

// CONSTANTS
const kPair: FloatingSelectionOptions = {
  sourceRect: makeRect(0, 0, 2, 1),
  pixels: [RED, BLUE],
  eraseColor: ERASE_COLOR
};

function drawRow(
  selection: FloatingSelection
): number[][] {
  const canvas = makeCanvas(5);
  const context = context2d(canvas);
  context.fillStyle = "#0f0";
  context.fillRect(0, 0, 5, 1);
  selection.draw(context);
  const pixels = canvasPixels(canvas);

  return Array.from(pixels.subarray(0, 5), (_, x) => readPixel(pixels, { x, y: 0 }, 5));
}

test("draws the moved pixels over a blanked source, both cut by the mask", () => {
  const cases: [string, Partial<FloatingSelectionOptions>, number, RGBA8[]][] = [
    ["at its source", {}, 0, [RED, BLUE, GREEN, GREEN, GREEN]],
    ["moved", {}, 3, [ERASE_COLOR, ERASE_COLOR, GREEN, RED, BLUE]],
    ["masked", { mask: [true, false] }, 3, [ERASE_COLOR, GREEN, GREEN, RED, GREEN]],
    ["source kept", { blankSource: false }, 3, [GREEN, GREEN, GREEN, RED, BLUE]],
    ["transparent erase", { eraseColor: TRANSPARENT }, 1, [TRANSPARENT, RED, BLUE, GREEN, GREEN]],
    ["transparent pixel", { pixels: [TRANSPARENT, BLUE] }, 3, [
      ERASE_COLOR,
      ERASE_COLOR,
      GREEN,
      TRANSPARENT,
      BLUE
    ]]
  ];
  for (const [name, options, x, expected] of cases) {
    const selection = new FloatingSelection();
    selection.create({ ...kPair, ...options });
    selection.updatePosition(makeRect(x, 0, 2, 1));
    assert.deepEqual(drawRow(selection), expected.map(rgba), name);
  }
});

test("reports each change while it floats, and draws nothing otherwise", () => {
  const selection = new FloatingSelection();
  let changes = 0;
  selection.on("changed", () => changes++);
  const untouched = Array.from({ length: 5 }, () => rgba(GREEN));

  selection.clear();
  selection.updatePosition(makeRect(1, 0, 2, 1));
  assert.deepEqual(drawRow(selection), untouched);
  assert.equal(changes, 0);

  selection.create(kPair);
  selection.updatePosition(makeRect(3, 0, 2, 1), false);
  assert.deepEqual([changes, selection.isActive], [2, true]);
  assert.deepEqual(drawRow(selection), [GREEN, GREEN, GREEN, RED, BLUE].map(rgba));
  selection.clear();
  assert.deepEqual([changes, selection.isActive], [3, false]);
  assert.deepEqual(drawRow(selection), untouched);
});
