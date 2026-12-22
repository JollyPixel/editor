// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ratioFromPointer,
  saturationValueFromPointer
} from "../../../src/controls/color/area.ts";

// CONSTANTS
const kRect = {
  left: 100,
  top: 50,
  width: 200,
  height: 100
};

test("Color.ratioFromPointer maps the rectangle to 0..1 and clamps outside it", () => {
  const cases = [
    [[100, 50], [0, 0]],
    [[200, 100], [0.5, 0.5]],
    [[300, 150], [1, 1]],
    [[-400, 900], [0, 1]]
  ];
  for (const [[x, y], [ratioX, ratioY]] of cases) {
    assert.deepEqual(ratioFromPointer({ x, y }, kRect), {
      x: ratioX,
      y: ratioY
    });
  }
});

test("Color.ratioFromPointer yields zero for an unlaid-out rectangle", () => {
  const rect = {
    left: 0,
    top: 0,
    width: 0,
    height: 0
  };

  assert.deepEqual(ratioFromPointer({ x: 10, y: 10 }, rect), { x: 0, y: 0 });
});

test("Color.saturationValueFromPointer grows saturation rightwards and value upwards", () => {
  const cases = [
    [[300, 50], [1, 1]],
    [[100, 150], [0, 0]],
    [[100, 50], [0, 1]]
  ];
  for (const [[x, y], [s, v]] of cases) {
    assert.deepEqual(saturationValueFromPointer({ x, y }, kRect), { s, v });
  }
});
