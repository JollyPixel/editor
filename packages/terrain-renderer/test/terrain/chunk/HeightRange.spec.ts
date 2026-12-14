// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  measureRange,
  mergeRanges
} from "#src/terrain/chunk/HeightRange.ts";

describe("HeightRange", () => {
  test("measureRange spans the lowest and highest height", () => {
    assert.deepEqual(measureRange(new Float32Array([3, -2, 7, 0])), { min: -2, max: 7 });
  });

  test("mergeRanges spans every known range and skips missing ones", () => {
    const merged = mergeRanges([
      { min: 0, max: 4 },
      null,
      undefined,
      { min: -6, max: 1 }
    ]);

    assert.deepEqual(merged, { min: -6, max: 4 });
  });

  test("mergeRanges of no known range is null", () => {
    assert.equal(mergeRanges([]), null);
    assert.equal(mergeRanges([null, undefined]), null);
  });
});
