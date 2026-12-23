// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  clamp,
  clampRectPosition,
  isVec2,
  pointInRect,
  vec2Equal
} from "#src/utils/math.ts";

test("clamp keeps a value within its bounds", () => {
  assert.deepEqual(
    [5, -5, 15].map((value) => clamp(value, 0, 10)),
    [5, 0, 10]
  );
});

test("clampRectPosition moves a rect within the size without resizing it", () => {
  for (const [x, y, side, expected] of [
    [2, 3, 5, [2, 3]],
    [8, 9, 5, [5, 5]],
    [-5, -5, 5, [0, 0]],
    [3, 3, 12, [0, 0]]
  ] as const) {
    assert.deepEqual(
      clampRectPosition(
        { x, y, width: side, height: side },
        { x: 10, y: 10 }
      ),
      { x: expected[0], y: expected[1], width: side, height: side }
    );
  }
});

test("pointInRect includes the top-left edges and excludes the bottom-right ones", () => {
  const rect = { x: 2, y: 3, width: 4, height: 5 };

  for (const [x, y, expected] of [
    [2, 3, true],
    [5, 7, true],
    [6, 4, false],
    [3, 8, false],
    [1, 4, false],
    [3, 2, false]
  ] as const) {
    assert.equal(pointInRect({ x, y }, rect), expected, `${x},${y}`);
  }
});

test("isVec2 accepts only objects with two numeric coordinates", () => {
  assert.ok(isVec2({ x: 1, y: 2 }));
  for (const value of [
    null,
    undefined,
    42,
    "vec2",
    {},
    { x: 1 },
    { y: 2 },
    { x: "1", y: 2 },
    { x: 1, y: "2" }
  ]) {
    assert.ok(!isVec2(value), JSON.stringify(value));
  }
});

test("vec2Equal compares coordinates and treats null as its own value", () => {
  const point = { x: 1, y: 2 };

  assert.ok(vec2Equal(point, { ...point }));
  assert.ok(vec2Equal(null, null));
  for (const other of [{ x: 1, y: 3 }, { x: 2, y: 2 }, null]) {
    assert.ok(!vec2Equal(point, other));
    assert.ok(!vec2Equal(other, point));
  }
});
