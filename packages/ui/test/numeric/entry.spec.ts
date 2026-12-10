// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  formatNumber,
  parseNumericEntry,
  quantize,
  stepNumericEntry,
  type NumericBounds
} from "../../src/numeric/entry.ts";

// CONSTANTS
const kBounds: NumericBounds = {
  step: 0.5,
  min: 0,
  max: 10
};
const kNoModifiers = {
  shiftKey: false,
  altKey: false
};

describe("Numeric.parseNumericEntry", () => {
  test("returns null for blank input", () => {
    assert.equal(parseNumericEntry("  ", kBounds), null);
  });

  test("passes a parse failure through", () => {
    const result = parseNumericEntry("alert(1)", kBounds);

    assert.equal(result?.ok, false);
  });

  test("quantizes and clamps an evaluated expression", () => {
    assert.deepEqual(parseNumericEntry("2.3", kBounds), {
      ok: true,
      value: 2.5
    });
    assert.deepEqual(parseNumericEntry("4*4", kBounds), {
      ok: true,
      value: 10
    });
  });
});

describe("Numeric.stepNumericEntry", () => {
  test("moves one step in either direction", () => {
    assert.equal(stepNumericEntry(2, 1, kNoModifiers, kBounds), 2.5);
    assert.equal(stepNumericEntry(2, -1, kNoModifiers, kBounds), 1.5);
  });

  test("scales the step with Shift and Alt", () => {
    assert.equal(
      stepNumericEntry(2, 1, { shiftKey: true, altKey: false }, kBounds),
      7
    );
    assert.equal(
      stepNumericEntry(2, 1, { shiftKey: false, altKey: true }, kBounds),
      2.05
    );
  });

  test("clamps to the bounds", () => {
    assert.equal(stepNumericEntry(10, 1, kNoModifiers, kBounds), 10);
    assert.equal(stepNumericEntry(0, -1, kNoModifiers, kBounds), 0);
  });
});

describe("Numeric.formatNumber", () => {
  test("follows the step's precision, so a 0.01 field does not jitter mid scrub", () => {
    assert.equal(
      formatNumber(0.5, 0.01),
      "0.50"
    );
    assert.equal(
      formatNumber(1, 0.1),
      "1.0"
    );
    assert.equal(
      formatNumber(12, 1),
      "12"
    );
  });

  test("keeps a value finer than its step rather than rounding an edit away", () => {
    assert.equal(
      formatNumber(0.125, 1),
      "0.125"
    );
  });

  test("returns an empty string for a non finite value", () => {
    assert.equal(
      formatNumber(Number.NaN, 1),
      ""
    );
    assert.equal(
      formatNumber(Number.POSITIVE_INFINITY, 1),
      ""
    );
  });

  test("handles a scientific step without emitting exponent digits as decimals", () => {
    assert.equal(
      formatNumber(0.001, 1e-3),
      "0.001"
    );
  });

  test("preserves the sign of a negative value", () => {
    assert.equal(
      formatNumber(-2.5, 0.1),
      "-2.5"
    );
  });
});

describe("Numeric.quantize", () => {
  test("snaps onto the step grid", () => {
    assert.equal(
      quantize(0.117, 0.05, -10, 10),
      0.1
    );
    assert.equal(
      quantize(7, 5, -100, 100),
      5
    );
  });

  test("clamps after snapping", () => {
    assert.equal(
      quantize(99, 1, 0, 10),
      10
    );
    assert.equal(
      quantize(-99, 1, 0, 10),
      0
    );
  });

  test("stays inside bounds finer than the step", () => {
    assert.equal(
      quantize(0, 1, 8.25, 8.75),
      8.25
    );
  });

  test("snaps to an off-grid bound when it is nearer than the grid", () => {
    assert.equal(
      quantize(1.06, 0.25, 0, 1.1),
      1.1
    );
    assert.equal(
      quantize(1.04, 0.25, 0, 1.1),
      1
    );
    assert.equal(
      quantize(1.1, 0.25, 0, 1.1),
      1.1
    );
  });

  test("clears float drift left by the snap", () => {
    assert.equal(
      quantize(0.30000000000000004, 0.1, -10, 10),
      0.3
    );
  });

  test("rounds to a whole number when the step is zero", () => {
    assert.equal(
      quantize(1.234, 0, -10, 10),
      1
    );
  });
});
