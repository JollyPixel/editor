// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";
import type { CubicBezierEasingJSON } from "@jolly-pixel/math";

// Import Internal Dependencies
import {
  BezierControl,
  type BezierHandle
} from "../../../src/controls/easing/BezierControl.ts";

// CONSTANTS
const kBezier: fc.Arbitrary<CubicBezierEasingJSON> = fc.record({
  type: fc.constant("cubicBezier" as const),
  x1: fc.double({ min: 0, max: 1, noNaN: true }),
  y1: fc.double({ min: -1, max: 2, noNaN: true }),
  x2: fc.double({ min: 0, max: 1, noNaN: true }),
  y2: fc.double({ min: -1, max: 2, noNaN: true })
});
const kHandle = fc.constantFrom<BezierHandle>(1, 2);
const kCoordinate = fc.double({ min: -5, max: 5, noNaN: true });

describe("BezierControl properties", () => {
  test("a dragged bezier handle stays in bounds, on the 0.01 grid", () => {
    fc.assert(
      fc.property(kBezier, kHandle, kCoordinate, kCoordinate, (json, handle, t, value) => {
        const point = new BezierControl(json, handle).moveTo({ t, value }).point;

        assert.ok(point.t >= 0 && point.t <= 1);
        assert.ok(point.value >= -1 && point.value <= 2);
        assert.strictEqual(BezierControl.TIME.quantize(point.t), point.t);
        assert.strictEqual(BezierControl.VALUE.quantize(point.value), point.value);
      })
    );
  });

  test("dragging one handle leaves the other where it was", () => {
    fc.assert(
      fc.property(kBezier, kHandle, kCoordinate, kCoordinate, (json, handle, t, value) => {
        const other: BezierHandle = handle === 1 ? 2 : 1;
        const moved = new BezierControl(json, handle).moveTo({ t, value });

        assert.deepEqual(
          new BezierControl(moved.json, other).point,
          new BezierControl(json, other).point
        );
      })
    );
  });

  test("dropping a handle where it already is changes nothing", () => {
    fc.assert(
      fc.property(kBezier, kHandle, kCoordinate, kCoordinate, (json, handle, t, value) => {
        const moved = new BezierControl(json, handle).moveTo({ t, value });

        assert.deepEqual(moved.moveTo(moved.point).json, moved.json);
      })
    );
  });
});
