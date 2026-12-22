// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  DISCRETE_HUE_STEP,
  DISCRETE_SATURATION_STEPS,
  HueSaturation
} from "../../../src/controls/color/HueSaturation.ts";
import { wrapHue } from "../../../src/controls/color/wrapHue.ts";

// CONSTANTS
const kHueSaturation: fc.Arbitrary<HueSaturation> = fc
  .tuple(
    fc.double({ min: 0, max: 360, maxExcluded: true, noNaN: true }),
    fc.double({ min: 0, max: 1, noNaN: true })
  )
  .map(([h, s]) => new HueSaturation(h, s));
const kRect = fc.record({
  left: fc.integer({ min: -500, max: 1500 }),
  top: fc.integer({ min: -500, max: 1500 }),
  width: fc.integer({ min: 20, max: 600 }),
  height: fc.integer({ min: 20, max: 600 })
});
const kHueKey = fc.constantFrom("ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown");

function hueDistance(
  a: number,
  b: number
): number {
  const delta = Math.abs(a - b) % 360;

  return Math.min(delta, 360 - delta);
}

describe("color wheel properties", () => {
  test("a pointer anywhere gives a hue in [0, 360) and a saturation in [0, 1]", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -10, max: 10, noNaN: true }),
        fc.double({ min: -10, max: 10, noNaN: true }),
        (x, y) => {
          const { h, s } = HueSaturation.at(x, y);

          assert.ok(h >= 0 && h < 360, `h ${h}`);
          assert.ok(s >= 0 && s <= 1, `s ${s}`);
        }
      )
    );
  });

  test("the pointer at a color's wheel position picks that color back", () => {
    fc.assert(
      fc.property(kHueSaturation, kRect, (point, rect) => {
        fc.pre(point.s > 1e-6);
        const size = Math.min(rect.width, rect.height);
        const position = point.position;
        const picked = HueSaturation.fromPointer({
          x: rect.left + (rect.width / 2) + ((position.x - 0.5) * size),
          y: rect.top + (rect.height / 2) + ((position.y - 0.5) * size)
        }, rect);

        assert.ok(Math.abs(picked.s - point.s) < 1e-9);
        assert.ok(hueDistance(picked.h, point.h) < 1e-6 / point.s);
      })
    );
  });

  test("snapping lands on a discrete sector and ring, and snapping again changes nothing", () => {
    fc.assert(
      fc.property(kHueSaturation, (point) => {
        const snapped = point.snapped();

        assert.ok(snapped.h >= 0 && snapped.h < 360);
        assert.strictEqual(snapped.h % DISCRETE_HUE_STEP, 0);
        assert.ok(Number.isInteger(snapped.s * DISCRETE_SATURATION_STEPS));
        assert.deepEqual(snapped.snapped(), snapped);
      })
    );
  });

  test("a hue key that crosses 0 or 360 wraps into [0, 360), the same hue modulo a turn", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 360, noNaN: true }),
        kHueKey,
        fc.double({ min: 0.01, max: 90, noNaN: true }),
        (hue, key, step) => {
          const wrapped = wrapHue(key, hue, step);
          const direction = key === "ArrowRight" || key === "ArrowUp" ? 1 : -1;
          const next = hue + (step * direction);
          if (next >= 0 && next <= 360) {
            assert.strictEqual(wrapped, null);

            return;
          }

          assert.ok(wrapped !== null && wrapped >= 0 && wrapped < 360, `wrapped ${wrapped}`);
          assert.ok(hueDistance(wrapped, next) < 1e-9);
        }
      )
    );
  });
});
