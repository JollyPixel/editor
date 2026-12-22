// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  decimalPlaces,
  measurePrecision,
  roundToPrecision
} from "../../../src/core/numeric/precision.ts";

// CONSTANTS
const kFinite = fc.double({
  noNaN: true,
  noDefaultInfinity: true
});
const kDecimals = fc.nat({ max: 12 });

describe("precision properties", () => {
  test("rounding a number to its own decimal places keeps it, up to the sign of zero", () => {
    fc.assert(
      fc.property(kFinite, (value) => {
        const places = decimalPlaces(value);
        fc.pre(places <= 12);

        assert.ok(roundToPrecision(value, places) === value);
      })
    );
  });

  test("a rounded number has no more decimal places than asked", () => {
    fc.assert(
      fc.property(fc.double({ min: -1e15, max: 1e15, noNaN: true }), kDecimals, (value, decimals) => {
        assert.ok(decimalPlaces(roundToPrecision(value, decimals)) <= decimals);
      })
    );
  });

  test("rounding twice to the same precision changes nothing, up to the sign of zero", () => {
    fc.assert(
      fc.property(fc.double({ min: -1e15, max: 1e15, noNaN: true }), kDecimals, (value, decimals) => {
        const once = roundToPrecision(value, decimals);

        assert.ok(roundToPrecision(once, decimals) === once);
      })
    );
  });

  test("the measured precision is the largest decimal count, capped at 12", () => {
    fc.assert(
      fc.property(fc.array(kFinite, { maxLength: 5 }), (values) => {
        const expected = Math.min(12, Math.max(0, ...values.map(decimalPlaces)));

        assert.strictEqual(measurePrecision(...values), expected);
      })
    );
  });
});
