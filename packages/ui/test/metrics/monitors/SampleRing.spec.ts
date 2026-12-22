// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SampleRing } from "../../../src/metrics/monitors/SampleRing.ts";

function readSamples(
  ring: SampleRing
): number[] {
  return Array.from(
    { length: ring.length },
    (_, index) => ring.at(index)
  );
}

function spliceModel(
  values: number[],
  value: number,
  limit: number
): void {
  values.push(value);
  if (values.length > limit) {
    values.splice(0, values.length - limit);
  }
}

describe("monitors.SampleRing", () => {
  test("starts empty and holds one sample after a reset", () => {
    const ring = new SampleRing();
    assert.equal(ring.length, 0);

    ring.push(4, 3);
    ring.push(5, 3);
    ring.reset(7);

    assert.deepEqual(readSamples(ring), [7]);
  });

  test("replaces every sample with the newest of a series", () => {
    const ring = new SampleRing();
    ring.push(9, 3);

    ring.replace([1, 2, 3, 4], 3);

    assert.deepEqual(readSamples(ring), [2, 3, 4]);
  });

  test("grows past its initial capacity in order", () => {
    const ring = new SampleRing();
    const expected: number[] = [];
    for (let value = 0; value < 300; value++) {
      ring.push(value, 200);
      spliceModel(expected, value, 200);
    }

    assert.deepEqual(readSamples(ring), expected);
  });

  test("trims like Array#splice for degenerate limits", () => {
    for (const limit of [0, -2, 2.5, Number.NaN, Infinity, -Infinity]) {
      const ring = new SampleRing();
      const expected: number[] = [];
      for (let value = 0; value < 8; value++) {
        ring.push(value, limit);
        spliceModel(expected, value, limit);
      }

      assert.deepEqual(readSamples(ring), expected, `limit ${limit}`);
    }
  });

  test("propagates NaN to the extremes like Math.min and Math.max", () => {
    const ring = new SampleRing();
    ring.push(1, 4);
    ring.push(Number.NaN, 4);

    assert.ok(Number.isNaN(ring.min()));
    assert.ok(Number.isNaN(ring.max()));
  });
});
