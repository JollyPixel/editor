// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  formatNumber,
  parseNumericEntry,
  quantize,
  stepNumericEntry,
  type NumericBounds
} from "../../../src/core/numeric/entry.ts";
import { modifierMultiplier } from "../../../src/core/numeric/modifierMultiplier.ts";

// CONSTANTS
const kStep = fc.constantFrom(1, 2, 5, 10, 0.1, 0.25, 0.5, 0.01, 0.001);
const kValue = fc.double({
  min: -1e6,
  max: 1e6,
  noNaN: true
});

const kBounds: fc.Arbitrary<NumericBounds> = fc
  .record({
    step: kStep,
    from: fc.integer({ min: -2000, max: 2000 }),
    span: fc.integer({ min: 1, max: 4000 })
  })
  .map(({ step, from, span }) => {
    return {
      step,
      min: Number((from * step).toFixed(3)),
      max: Number(((from + span) * step).toFixed(3))
    };
  });

const kOffGridBounds: fc.Arbitrary<NumericBounds> = fc
  .record({
    step: kStep,
    min: fc.integer({ min: -1000, max: 1000 }),
    span: fc.integer({ min: 1, max: 1000 })
  })
  .map(({ step, min, span }) => {
    return {
      step,
      min: min / 7,
      max: (min + span) / 7
    };
  });

const kModifiers = fc.record({
  shiftKey: fc.boolean(),
  altKey: fc.boolean()
});

describe("numeric entry properties", () => {
  test("quantize lands inside the bounds", () => {
    fc.assert(
      fc.property(kValue, fc.oneof(kBounds, kOffGridBounds), (value, { step, min, max }) => {
        const result = quantize(value, step, min, max);

        assert.ok(result >= min && result <= max, `${result} outside [${min}, ${max}]`);
      })
    );
  });

  test("quantizing a quantized value changes nothing, even when a bound is off the step grid", () => {
    fc.assert(
      fc.property(kValue, fc.oneof(kBounds, kOffGridBounds), (value, { step, min, max }) => {
        const once = quantize(value, step, min, max);

        assert.strictEqual(quantize(once, step, min, max), once);
      })
    );
  });

  test("a committed value survives being displayed and committed again", () => {
    fc.assert(
      fc.property(kValue, kBounds, (value, bounds) => {
        const committed = quantize(value, bounds.step, bounds.min, bounds.max);
        const text = formatNumber(committed, bounds.step);

        assert.deepEqual(parseNumericEntry(text, bounds), {
          ok: true,
          value: committed
        });
      })
    );
  });

  test("stepping up then down returns to an on-grid value away from the bounds", () => {
    fc.assert(
      fc.property(kBounds, kModifiers, fc.nat({ max: 4000 }), (bounds, modifiers, offset) => {
        const stride = bounds.step * modifierMultiplier(modifiers);
        const start = quantize(bounds.min + (offset * bounds.step), bounds.step, bounds.min, bounds.max);
        fc.pre(start - stride >= bounds.min && start + stride <= bounds.max);
        const up = stepNumericEntry(start, 1, modifiers, bounds);

        assert.ok(up > start);
        assert.strictEqual(stepNumericEntry(up, -1, modifiers, bounds), start);
      })
    );
  });

  test("stepping never leaves the bounds and never moves against its direction", () => {
    fc.assert(
      fc.property(kBounds, kModifiers, kValue, fc.constantFrom<1 | -1>(1, -1), (
        bounds,
        modifiers,
        value,
        direction
      ) => {
        const start = quantize(value, bounds.step, bounds.min, bounds.max);
        const next = stepNumericEntry(start, direction, modifiers, bounds);

        assert.ok(next >= bounds.min && next <= bounds.max);
        assert.ok(direction === 1 ? next >= start : next <= start);
      })
    );
  });
});
