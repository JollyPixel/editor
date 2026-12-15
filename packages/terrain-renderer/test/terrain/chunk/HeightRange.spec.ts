// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { HeightRange } from "#src/terrain/chunk/HeightRange.ts";

describe("HeightRange", () => {
  test("measure spans the lowest and highest height", () => {
    assert.deepEqual(HeightRange.measure(new Float32Array([3, -2, 7, 0])), new HeightRange(-2, 7));
  });

  test("union spans every known range and skips missing ones", () => {
    const union = HeightRange.union([
      new HeightRange(0, 4),
      null,
      undefined,
      new HeightRange(-6, 1)
    ]);

    assert.deepEqual(union, new HeightRange(-6, 4));
  });

  test("the union of no known range is null", () => {
    assert.equal(HeightRange.union([]), null);
    assert.equal(HeightRange.union([null, undefined]), null);
  });

  test("a range cannot start above its end, nor hold what is not a number", () => {
    assert.throws(() => new HeightRange(2, 1), RangeError);
    assert.throws(() => new HeightRange(NaN, 1), RangeError);
    assert.equal(new HeightRange(0, 1).holds(Float32Array.of(0, NaN)), false);
    assert.equal(new HeightRange(0, 1).holds(Float32Array.of(0, 1)), true);
  });

  test("its ends map to the first and last 16-bit values and back", () => {
    const heights = Float32Array.of(-100, 0, 300);
    const range = HeightRange.measure(heights);
    const samples = range.quantize(heights);

    assert.deepEqual([...samples], [0, 16384, 65535]);
    const expanded = range.expand({ width: 3, height: 1, depth: 16, samples });
    for (const [index, height] of heights.entries()) {
      assert.ok(Math.abs(expanded[index] - height) < 400 / 65535);
    }
  });

  test("flat ground writes zeros and reads back its height", () => {
    const range = new HeightRange(7, 7);
    const samples = range.quantize(Float32Array.of(7, 7));

    assert.deepEqual([...samples], [0, 0]);
    assert.deepEqual([...range.expand({ width: 2, height: 1, depth: 16, samples })], [7, 7]);
  });

  test("an 8-bit image spans the whole range too", () => {
    const samples = Uint16Array.of(0, 255);

    assert.deepEqual(
      [...new HeightRange(10, 20).expand({ width: 2, height: 1, depth: 8, samples })],
      [10, 20]
    );
  });
});
