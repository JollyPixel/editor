// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { HueSaturation } from "../../../src/controls/color/HueSaturation.ts";
import type { AreaRect } from "../../../src/controls/color/area.ts";

// CONSTANTS
const kRect: AreaRect = {
  left: 100,
  top: 50,
  width: 200,
  height: 200
};

function assertClose(
  actual: number,
  expected: number
): void {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
}

describe("Color.HueSaturation.fromPointer", () => {
  test("puts hue 0 at the top and turns clockwise", () => {
    const top = HueSaturation.fromPointer({ x: 200, y: 50 }, kRect);
    const right = HueSaturation.fromPointer({ x: 300, y: 150 }, kRect);
    const bottom = HueSaturation.fromPointer({ x: 200, y: 250 }, kRect);
    const left = HueSaturation.fromPointer({ x: 100, y: 150 }, kRect);

    assertClose(top.h, 0);
    assertClose(right.h, 90);
    assertClose(bottom.h, 180);
    assertClose(left.h, 270);
    assertClose(top.s, 1);
  });

  test("reads saturation from the radius and clamps outside the disc", () => {
    assertClose(HueSaturation.fromPointer({ x: 200, y: 150 }, kRect).s, 0);
    assertClose(HueSaturation.fromPointer({ x: 250, y: 150 }, kRect).s, 0.5);
    assert.equal(HueSaturation.fromPointer({ x: 500, y: 150 }, kRect).s, 1);
  });

  test("position places the cursor back where the pointer was", () => {
    const picked = HueSaturation.fromPointer({ x: 260, y: 90 }, kRect);
    const { x, y } = picked.position;

    assertClose(x, 0.8);
    assertClose(y, 0.2);
  });
});

describe("Color.HueSaturation.snapped", () => {
  test("snaps hue to 30 degree sectors and saturation to quarter rings", () => {
    assert.deepEqual(new HueSaturation(44, 0.6).snapped(), new HueSaturation(30, 0.5));
    assert.deepEqual(new HueSaturation(350, 0.9).snapped(), new HueSaturation(0, 1));
    assert.deepEqual(new HueSaturation(100, 0.1).snapped(), new HueSaturation(90, 0));
  });
});
