// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  rekeyVectorValue,
  resolveAxisKeys
} from "../../../src/controls/math/axes.ts";
import type { Vector2Pair } from "../../../src/controls/math/types.ts";

// CONSTANTS
const kPair = fc.constantFrom<Vector2Pair>("xy", "xz", "yz");
const kComponent = fc.double({ noNaN: true, noDefaultInfinity: true });

describe("axes properties", () => {
  test("switching the axis pair and back keeps both components", () => {
    fc.assert(
      fc.property(kPair, kPair, kComponent, kComponent, (from, to, first, second) => {
        const fromKeys = resolveAxisKeys(from);
        const toKeys = resolveAxisKeys(to);
        fc.pre(from !== to);
        const value = {
          [fromKeys[0]]: first,
          [fromKeys[1]]: second
        };
        const moved = rekeyVectorValue(value, fromKeys, toKeys);
        assert.ok(moved);

        assert.deepEqual(Object.keys(moved), [...toKeys]);
        assert.deepEqual(rekeyVectorValue(moved, toKeys, fromKeys), value);
      })
    );
  });

  test("a value already keyed for the pair is left alone", () => {
    fc.assert(
      fc.property(kPair, kComponent, kComponent, (pair, first, second) => {
        const keys = resolveAxisKeys(pair);

        assert.strictEqual(rekeyVectorValue({
          [keys[0]]: first,
          [keys[1]]: second
        }, null, keys), null);
      })
    );
  });
});
