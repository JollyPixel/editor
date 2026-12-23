// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SelectionEraseColor } from "#src/selection/SelectionEraseColor.ts";
import { PixelBuffer } from "#src/buffer/PixelBuffer.ts";
import type { RGBA8, SelectionRect } from "#src/types.ts";
import {
  BLUE,
  RED,
  TRANSPARENT,
  WHITE
} from "../helpers/colors.ts";

// CONSTANTS
const kColors: Record<string, RGBA8> = {
  r: RED,
  b: BLUE,
  ".": WHITE
};

function eraseColor(
  rows: string[],
  rect: SelectionRect,
  explicit?: RGBA8
): RGBA8 {
  const buffer = new PixelBuffer({
    size: { x: rows[0].length, y: rows.length }
  });
  rows.forEach((row, y) => [...row].forEach((cell, x) => {
    buffer.drawPixels(
      [{ x, y }],
      kColors[cell]
    );
  }));

  return new SelectionEraseColor(explicit).resolve(buffer, rect);
}

test("SelectionEraseColor picks the most frequent color of the ring around the rect", () => {
  const center = { x: 1, y: 1, width: 2, height: 1 };

  assert.deepEqual(
    eraseColor(["bbb.", ".rr.", "bbb."], center),
    BLUE
  );
  assert.deepEqual(
    eraseColor(["bbb.", ".rr.", "bbb."], center, RED),
    RED,
    "an explicit color wins"
  );
  assert.deepEqual(
    eraseColor(["rrrb", "b..b", "rrbb"], center),
    RED,
    "a tie goes to the color met first"
  );
  assert.deepEqual(
    eraseColor(["bbrr", "b..r", "brrr"], center),
    RED,
    "the corners count"
  );
});

test("SelectionEraseColor samples only in-bounds neighbors", () => {
  const rows = ["....", "....", "....", "...."];

  assert.deepEqual(
    eraseColor(rows, { x: 0, y: 0, width: 2, height: 2 }),
    WHITE
  );
  assert.deepEqual(
    eraseColor(rows, { x: 0, y: 0, width: 4, height: 4 }),
    TRANSPARENT
  );
});
