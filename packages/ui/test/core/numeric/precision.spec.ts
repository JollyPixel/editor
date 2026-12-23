// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  decimalPlaces,
  measurePrecision,
  roundToPrecision
} from "../../../src/core/numeric/precision.ts";

describe("Numeric.decimalPlaces", () => {
  test("counts decimals of a finite value", () => {
    assert.equal(decimalPlaces(3), 0);
    assert.equal(decimalPlaces(0.25), 2);
    assert.equal(decimalPlaces(-1.125), 3);
  });

  test("reads the exponent of e- notation", () => {
    assert.equal(decimalPlaces(1e-7), 7);
  });

  test("adds the mantissa decimals of e- notation", () => {
    assert.equal(decimalPlaces(2.5e-7), 8);
    assert.equal(decimalPlaces(1.0000000000000002e-12), 28);
  });

  test("returns zero for a non finite value", () => {
    assert.equal(decimalPlaces(Number.NaN), 0);
    assert.equal(decimalPlaces(Number.POSITIVE_INFINITY), 0);
  });
});

describe("Numeric.measurePrecision", () => {
  test("keeps the finest precision among its values", () => {
    assert.equal(measurePrecision(0.1, 0.001, 5), 3);
  });
});

describe("Numeric.roundToPrecision", () => {
  test("clears float drift at the given precision", () => {
    assert.equal(roundToPrecision(0.1 + 0.2, 1), 0.3);
  });

  test("never returns a negative zero", () => {
    assert.ok(Object.is(roundToPrecision(-0.04, 1), 0));
  });

  test("caps the decimals at twelve", () => {
    assert.equal(roundToPrecision(0.1234567890123456, 20), 0.123456789012);
  });
});
