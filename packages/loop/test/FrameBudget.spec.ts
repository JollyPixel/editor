// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { FrameBudget, ManualClock } from "../src/index.ts";

// CONSTANTS
const kRevoked = { budget: 0, elapsed: 0, remaining: 0, expired: true };

function read(
  { budget, elapsed, remaining, expired }: FrameBudget
) {
  return { budget, elapsed, remaining, expired };
}

describe("Loop.FrameBudget", () => {
  test("counts down from start() to the deadline, and re-arms from the current time", () => {
    const clock = new ManualClock(50);
    const budget = new FrameBudget(clock);
    const armed = { budget: 4, elapsed: 0, remaining: 4, expired: false };

    assert.deepEqual(read(budget.start(4)), armed);
    clock.advance(3);
    assert.deepEqual(read(budget), { ...armed, elapsed: 3, remaining: 1 });
    clock.advance(1);
    assert.deepEqual(read(budget), { ...armed, elapsed: 4, remaining: 0, expired: true });
    clock.advance(96);
    assert.deepEqual(read(budget), { ...armed, elapsed: 100, remaining: 0, expired: true });
    assert.deepEqual(read(budget.start(4)), armed);
  });

  test("is expired before start(), after clear() and with a zero budget", () => {
    const budget = new FrameBudget(new ManualClock(50));

    assert.deepEqual(read(budget), kRevoked);
    assert.deepEqual(read(budget.start(4).clear()), kRevoked);
    assert.deepEqual(read(budget.start(0)), kRevoked);
  });

  test("measures real time by default", () => {
    assert.equal(new FrameBudget().start(60_000).expired, false);
  });

  test("rejects a negative or non-finite budget", () => {
    for (const value of [-1, NaN, Infinity]) {
      assert.throws(() => new FrameBudget().start(value), {
        name: "RangeError",
        message: `budgetMs must be a finite number >= 0, got ${value}`
      });
    }
  });
});
