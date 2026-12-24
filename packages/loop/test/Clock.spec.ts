// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ManualClock, PerformanceClock } from "../src/index.ts";

describe("Loop.Clock", () => {
  test("ManualClock starts at zero or the given time, and moves only when told", () => {
    const clock = new ManualClock(100);

    assert.equal(new ManualClock().now(), 0);
    assert.equal(clock.now(), 100);
    assert.equal(clock.advance(50), 150);
    assert.equal(clock.advance(50), 200);
    assert.equal(clock.now(), 200);
    assert.equal(clock.set(10), 10);
    assert.equal(clock.now(), 10);
  });

  test("PerformanceClock reads performance.now()", () => {
    const before = performance.now();
    const value = new PerformanceClock().now();

    assert.ok(value >= before && value <= performance.now());
  });
});
