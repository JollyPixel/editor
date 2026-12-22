// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { clampToViewport } from "../../../src/core/geometry/clampToViewport.ts";

// CONSTANTS
const kCoordinate = fc.integer({
  min: -4000,
  max: 4000
});
const kLength = fc.integer({
  min: 0,
  max: 2000
});
const kUnit = fc.double({
  min: 0,
  max: 1,
  noNaN: true
});
const kSize = fc.record({
  width: kLength,
  height: kLength
});

describe("clampToViewport properties", () => {
  test("a rect that fits ends fully inside the viewport, a larger one at the leading edge", () => {
    fc.assert(
      fc.property(kCoordinate, kCoordinate, kSize, kSize, (x, y, rect, viewport) => {
        const position = clampToViewport({
          x,
          y,
          rect,
          viewport
        });

        for (const [value, size, available] of [
          [position.x, rect.width, viewport.width],
          [position.y, rect.height, viewport.height]
        ]) {
          if (size >= available) {
            assert.strictEqual(value, 0);
          }
          else {
            assert.ok(value >= 0 && value + size <= available);
          }
        }
      })
    );
  });

  test("a position already inside the viewport is kept", () => {
    fc.assert(
      fc.property(kSize, kSize, kUnit, kUnit, (
        rect,
        viewport,
        u,
        v
      ) => {
        fc.pre(rect.width < viewport.width && rect.height < viewport.height);
        const x = Math.floor(u * (viewport.width - rect.width));
        const y = Math.floor(v * (viewport.height - rect.height));

        assert.deepEqual(
          clampToViewport({
            x,
            y,
            rect,
            viewport
          }),
          {
            x,
            y
          }
        );
      })
    );
  });

  test("clamping twice gives the same position as clamping once", () => {
    fc.assert(
      fc.property(kCoordinate, kCoordinate, kSize, kSize, (x, y, rect, viewport) => {
        const once = clampToViewport({
          x,
          y,
          rect,
          viewport
        });

        assert.deepEqual(
          clampToViewport({
            ...once,
            rect,
            viewport
          }),
          once
        );
      })
    );
  });
});
