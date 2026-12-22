// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { NumericRange } from "../../../src/core/numeric/NumericRange.ts";
import { modifierMultiplier } from "../../../src/core/numeric/modifierMultiplier.ts";

// CONSTANTS
const kStep = fc.constantFrom(1, 2, 5, 10, 0.1, 0.25, 0.5, 0.01, 0.001);
const kValue = fc.double({
  min: -1e6,
  max: 1e6,
  noNaN: true
});

const kRange: fc.Arbitrary<NumericRange> = fc
  .record({
    step: kStep,
    from: fc.integer({ min: -2000, max: 2000 }),
    span: fc.integer({ min: 1, max: 4000 })
  })
  .map(({ step, from, span }) => new NumericRange({
    step,
    min: Number((from * step).toFixed(3)),
    max: Number(((from + span) * step).toFixed(3))
  }));

const kOffGridRange: fc.Arbitrary<NumericRange> = fc
  .record({
    step: kStep,
    min: fc.integer({ min: -1000, max: 1000 }),
    span: fc.integer({ min: 1, max: 1000 })
  })
  .map(({ step, min, span }) => new NumericRange({
    step,
    min: min / 7,
    max: (min + span) / 7
  }));

const kModifiers = fc.record({
  shiftKey: fc.boolean(),
  altKey: fc.boolean()
});

describe("NumericRange properties", () => {
  test("quantize lands inside the bounds", () => {
    fc.assert(
      fc.property(kValue, fc.oneof(kRange, kOffGridRange), (value, range) => {
        const result = range.quantize(value);

        assert.ok(
          result >= range.min && result <= range.max,
          `${result} outside [${range.min}, ${range.max}]`
        );
      })
    );
  });

  test("quantizing a quantized value changes nothing, even when a bound is off the step grid", () => {
    fc.assert(
      fc.property(kValue, fc.oneof(kRange, kOffGridRange), (value, range) => {
        const once = range.quantize(value);

        assert.strictEqual(range.quantize(once), once);
      })
    );
  });

  test("a committed value survives being displayed and committed again", () => {
    fc.assert(
      fc.property(kValue, kRange, (value, range) => {
        const committed = range.quantize(value);
        const text = range.format(committed);

        assert.deepEqual(range.parse(text), {
          ok: true,
          value: committed
        });
      })
    );
  });

  test("stepping up then down returns to an on-grid value away from the bounds", () => {
    fc.assert(
      fc.property(kRange, kModifiers, fc.nat({ max: 4000 }), (range, modifiers, offset) => {
        const stride = range.step * modifierMultiplier(modifiers);
        const start = range.quantize(range.min + (offset * range.step));
        fc.pre(start - stride >= range.min && start + stride <= range.max);
        const up = range.nudge(start, 1, modifiers);

        assert.ok(up > start);
        assert.strictEqual(range.nudge(up, -1, modifiers), start);
      })
    );
  });

  test("stepping never leaves the bounds and never moves against its direction", () => {
    fc.assert(
      fc.property(kRange, kModifiers, kValue, fc.constantFrom<1 | -1>(1, -1), (
        range,
        modifiers,
        value,
        direction
      ) => {
        const start = range.quantize(value);
        const next = range.nudge(start, direction, modifiers);

        assert.ok(next >= range.min && next <= range.max);
        assert.ok(direction === 1 ? next >= start : next <= start);
      })
    );
  });
});
