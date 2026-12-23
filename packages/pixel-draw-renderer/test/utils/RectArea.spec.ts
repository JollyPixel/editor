// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { RectArea } from "#src/utils/RectArea.ts";

// CONSTANTS
const kBounds = { x: 10, y: 10 };

function area(
  x: number,
  y: number,
  width: number,
  height: number
): RectArea {
  return new RectArea({ x, y, width, height });
}

describe("RectArea", () => {
  test("rowsWithin clips rows while keeping their indices in the original area", () => {
    assert.deepEqual(
      [...area(-1, -1, 3, 3).rowsWithin({ x: 2, y: 2 })],
      [
        { x: 0, y: 0, length: 2, sourceIndex: 4, indexInBounds: 0 },
        { x: 0, y: 1, length: 2, sourceIndex: 7, indexInBounds: 2 }
      ]
    );
    assert.deepEqual([...area(5, 5, 2, 2).rowsWithin({ x: 2, y: 2 })], []);
  });

  test("bounding surrounds the in-bounds positions", () => {
    const positions = [
      { x: -1, y: 1 },
      { x: 4, y: 1 },
      { x: 2, y: -1 },
      { x: 2, y: 4 },
      { x: 1, y: 3 },
      { x: 3, y: 2 }
    ];

    assert.deepEqual(
      RectArea.bounding(positions, { x: 4, y: 4 }),
      area(1, 2, 3, 2)
    );
    assert.deepEqual(
      RectArea.bounding(positions, { x: 4, y: 4 })?.bounds,
      { x: 1, y: 2, width: 3, height: 2 }
    );
    assert.deepEqual(
      RectArea.bounding(positions)?.bounds,
      { x: -1, y: -1, width: 6, height: 6 }
    );
    assert.equal(RectArea.bounding([], kBounds), null);
  });

  test("fitsWithin and contains require the complete area inside", () => {
    for (const [x, y, expected] of [
      [0, 0, true],
      [7, 8, true],
      [8, 8, false],
      [7, 9, false],
      [-1, 0, false],
      [0, -1, false]
    ] as const) {
      assert.equal(area(x, y, 3, 2).fitsWithin(kBounds), expected, `${x},${y}`);
      assert.equal(
        area(0, 0, 10, 10).contains({ x, y, width: 3, height: 2 }),
        expected,
        `${x},${y}`
      );
    }
  });

  test("intersection keeps the in-bounds portion", () => {
    for (const [rect, expected] of [
      [area(2, 3, 4, 5), area(2, 3, 4, 5)],
      [area(-2, -3, 15, 16), area(0, 0, 10, 10)],
      [area(-3, 2, 5, 4), area(0, 2, 2, 4)],
      [area(-4, 2, 3, 4), null]
    ] as const) {
      assert.deepEqual(
        rect.intersection(kBounds),
        expected && expected.bounds
      );
    }
  });

  test("intersects requires a shared pixel, not a shared edge", () => {
    for (const [other, expected] of [
      [area(5, 5, 3, 3), true],
      [area(0, 0, 10, 10), true],
      [area(6, 2, 2, 4), false],
      [area(2, 0, 4, 2), false],
      [area(10, 10, 2, 2), false]
    ] as const) {
      assert.equal(area(2, 2, 4, 4).intersects(other.bounds), expected);
    }
  });

  test("resized moves the dragged sides, at least 1px from the anchored ones", () => {
    for (const [handle, x, y, expected] of [
      ["se", 2, -3, area(0, 0, 10, 5)],
      ["nw", 2, -3, area(2, -3, 6, 11)],
      ["n", 5, 2, area(0, 2, 8, 6)],
      ["e", -20, 5, area(0, 0, 1, 8)],
      ["w", 20, 5, area(7, 0, 1, 8)],
      ["s", 5, -20, area(0, 0, 8, 1)],
      ["n", 5, 20, area(0, 7, 8, 1)]
    ] as const) {
      assert.deepEqual(
        area(0, 0, 8, 8).resized(handle, { x, y }).bounds,
        expected.bounds,
        handle
      );
    }
  });
});
