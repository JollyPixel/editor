// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { unitRatio } from "../../../src/core/numeric/bounds.ts";

// CONSTANTS
const kNumber = fc.double({
  min: -1e9,
  max: 1e9,
  noNaN: true
});

describe("unitRatio properties", () => {
  test("the ratio lies in [0, 1], 0 at min and 1 at max", () => {
    fc.assert(
      fc.property(kNumber, kNumber, kNumber, (value, a, b) => {
        const min = Math.min(a, b);
        const max = Math.max(a, b);
        fc.pre(max > min);
        const ratio = unitRatio(value, min, max);

        assert.ok(ratio >= 0 && ratio <= 1);
        assert.strictEqual(unitRatio(min, min, max), 0);
        assert.strictEqual(unitRatio(max, min, max), 1);
      })
    );
  });

  test("the ratio never decreases as the value grows", () => {
    fc.assert(
      fc.property(kNumber, kNumber, kNumber, kNumber, (v1, v2, a, b) => {
        const min = Math.min(a, b);
        const max = Math.max(a, b);
        fc.pre(max > min);

        assert.ok(unitRatio(Math.min(v1, v2), min, max) <= unitRatio(Math.max(v1, v2), min, max));
      })
    );
  });

  test("an empty or inverted range gives the degenerate ratio", () => {
    fc.assert(
      fc.property(kNumber, kNumber, kNumber, fc.double({ min: 0, max: 1, noNaN: true }), (
        value,
        a,
        b,
        degenerate
      ) => {
        assert.strictEqual(unitRatio(value, Math.max(a, b), Math.min(a, b), degenerate), degenerate);
      })
    );
  });
});
