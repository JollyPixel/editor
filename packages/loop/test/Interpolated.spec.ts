// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Interpolated, lerpNumber } from "../src/index.ts";

function read(
  value: Interpolated<number>
): number[] {
  return [value.previous, value.at(0.5), value.current];
}

describe("Loop.Interpolated", () => {
  test("lerpNumber() blends the endpoints", () => {
    assert.equal(lerpNumber(0, 10, 0), 0);
    assert.equal(lerpNumber(0, 10, 1), 10);
    assert.equal(lerpNumber(0, 10, 0.25), 2.5);
    assert.equal(lerpNumber(-10, 10, 0.5), 0);
  });

  test("push() shifts current into previous, reset() cancels the blend", () => {
    const value = new Interpolated(5, lerpNumber);

    assert.deepEqual(read(value), [5, 5, 5]);
    assert.deepEqual(read(value.push(10)), [5, 7.5, 10]);
    assert.deepEqual(read(value.push(30)), [10, 20, 30]);
    assert.deepEqual(read(value.reset(100)), [100, 100, 100]);
  });

  test("at() lerps any type, but returns the samples at and beyond the endpoints", () => {
    const previous = { x: 0 };
    const current = { x: 10 };
    const value = new Interpolated(previous, (from, to, alpha) => {
      return { x: lerpNumber(from.x, to.x, alpha) };
    }).push(current);

    assert.deepEqual(value.at(0.25), { x: 2.5 });
    assert.equal(value.at(-1), previous);
    assert.equal(value.at(0), previous);
    assert.equal(value.at(1), current);
    assert.equal(value.at(4), current);
  });
});
