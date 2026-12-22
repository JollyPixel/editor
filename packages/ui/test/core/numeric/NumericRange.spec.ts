// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { NumericRange } from "../../../src/core/numeric/NumericRange.ts";

// CONSTANTS
const kRange = new NumericRange({
  step: 0.5,
  min: 0,
  max: 10
});
const kNoModifiers = {
  shiftKey: false,
  altKey: false
};

describe("Numeric.NumericRange.parse", () => {
  test("returns null for blank input", () => {
    assert.equal(kRange.parse("  "), null);
  });

  test("passes a parse failure through", () => {
    const result = kRange.parse("alert(1)");

    assert.equal(result?.ok, false);
  });

  test("quantizes and clamps an evaluated expression", () => {
    assert.deepEqual(kRange.parse("2.3"), {
      ok: true,
      value: 2.5
    });
    assert.deepEqual(kRange.parse("4*4"), {
      ok: true,
      value: 10
    });
  });
});

describe("Numeric.NumericRange.nudge", () => {
  test("moves one step in either direction", () => {
    assert.equal(kRange.nudge(2, 1, kNoModifiers), 2.5);
    assert.equal(kRange.nudge(2, -1, kNoModifiers), 1.5);
  });

  test("scales the step with Shift and Alt", () => {
    assert.equal(kRange.nudge(2, 1, { shiftKey: true, altKey: false }), 7);
    assert.equal(kRange.nudge(2, 1, { shiftKey: false, altKey: true }), 2.05);
  });
});

describe("Numeric.NumericRange.format", () => {
  test("follows the step's precision, so a 0.01 field does not jitter mid scrub", () => {
    assert.equal(new NumericRange({ step: 0.01 }).format(0.5), "0.50");
    assert.equal(new NumericRange({ step: 0.1 }).format(1), "1.0");
    assert.equal(new NumericRange({ step: 1 }).format(12), "12");
  });

  test("keeps a value finer than its step rather than rounding an edit away", () => {
    assert.equal(new NumericRange({ step: 1 }).format(0.125), "0.125");
  });

  test("returns an empty string for a non finite value", () => {
    assert.equal(new NumericRange({ step: 1 }).format(Number.NaN), "");
    assert.equal(new NumericRange({ step: 1 }).format(Number.POSITIVE_INFINITY), "");
  });

  test("handles a scientific step without emitting exponent digits as decimals", () => {
    assert.equal(new NumericRange({ step: 1e-3 }).format(0.001), "0.001");
  });

  test("preserves the sign of a negative value", () => {
    assert.equal(new NumericRange({ step: 0.1 }).format(-2.5), "-2.5");
  });
});

describe("Numeric.NumericRange.quantize", () => {
  test("snaps onto the step grid", () => {
    assert.equal(new NumericRange({ step: 0.05, min: -10, max: 10 }).quantize(0.117), 0.1);
    assert.equal(new NumericRange({ step: 5, min: -100, max: 100 }).quantize(7), 5);
  });

  test("snaps to an off-grid bound when it is nearer than the grid", () => {
    assert.equal(new NumericRange({ step: 0.25, min: 0, max: 1.1 }).quantize(1.06), 1.1);
    assert.equal(new NumericRange({ step: 0.25, min: 0, max: 1.1 }).quantize(1.04), 1);
    assert.equal(new NumericRange({ step: 0.25, min: 0, max: 1.1 }).quantize(1.1), 1.1);
  });

  test("clears float drift left by the snap", () => {
    assert.equal(new NumericRange({ step: 0.1, min: -10, max: 10 }).quantize(0.30000000000000004), 0.3);
  });

  test("rounds to a whole number when the step is zero", () => {
    assert.equal(new NumericRange({ step: 0, min: -10, max: 10 }).quantize(1.234), 1);
  });
});
