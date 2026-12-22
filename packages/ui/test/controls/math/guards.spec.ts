// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  isQuatLike,
  isTransformLike,
  isVec2Like,
  isVec3Like,
  isVec4Like,
  parseVec2Pair
} from "../../../src/controls/math/guards.ts";

// CONSTANTS
const kVector3 = { x: 1, y: 2, z: 3 };
const kVector4 = { x: 0, y: 0, z: 0, w: 1 };

test("Math.guards vector guards need every axis to be numeric and accept wider values", () => {
  class Point {
    x = 1;
    y = 2;
    z = 3;
    length(): number {
      return 0;
    }
  }

  assert.ok(isVec2Like({ x: 1, y: 2 }));
  assert.ok(isVec2Like(kVector3));
  assert.ok(isVec3Like(new Point()));
  assert.ok(isVec4Like(kVector4));
  assert.ok(isQuatLike(kVector4));
  for (const value of [{ x: 1, y: "2" }, null, 4]) {
    assert.equal(isVec2Like(value), false);
  }
  assert.equal(isVec3Like({ x: 1, y: 2 }), false);
  assert.equal(isVec4Like(kVector3), false);
});

test("Math.guards.isTransformLike needs a four-axis rotation", () => {
  const transform = {
    position: kVector3,
    rotation: kVector4,
    scale: kVector3
  };

  assert.ok(isTransformLike(transform));
  assert.equal(isTransformLike({ ...transform, rotation: kVector3 }), false);
});

test("Math.guards.parseVec2Pair names the plane of exactly two numeric axes", () => {
  const cases: [value: unknown, pair: string | null][] = [
    [{ x: 1, y: 2 }, "xy"],
    [{ x: 1, z: 2 }, "xz"],
    [{ z: 2, x: 1 }, "xz"],
    [{ y: 1, z: 2 }, "yz"],
    [kVector3, null],
    [kVector4, null],
    [{ x: 1 }, null],
    [{ x: 1, z: "2" }, null],
    [null, null],
    [4, null]
  ];
  for (const [value, pair] of cases) {
    assert.equal(parseVec2Pair(value), pair, JSON.stringify(value));
  }
});
