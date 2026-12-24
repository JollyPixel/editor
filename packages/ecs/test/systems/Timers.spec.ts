// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Timers } from "../../src/systems/Timers.ts";

describe("Systems.Timers", () => {
  test("fires a timer once its delay has elapsed, then drops it", () => {
    const timers = new Timers();
    const callback = mock.fn();
    timers.advance(1);
    const timer = timers.schedule(1, callback);
    timers.advance(1.5);
    assert.equal(callback.mock.callCount(), 0);
    timers.advance(2);
    timers.advance(3);
    assert.equal(callback.mock.callCount(), 1);
    assert.equal(timer.active, false);
    assert.equal(timers.pending, false);
  });

  test("fires a repeating timer once per advance, even behind schedule", () => {
    const timers = new Timers();
    const callback = mock.fn();
    timers.schedule(1, callback, { repeat: true });
    for (const now of [1, 5, 5.5, 6]) {
      timers.advance(now);
    }
    assert.equal(callback.mock.callCount(), 3);
    assert.equal(timers.pending, true);
  });

  test("fires in due order, never a timer an earlier callback cancelled", () => {
    const timers = new Timers();
    const fired: string[] = [];
    timers.schedule(2, () => fired.push("late"));
    const cancelled = timers.schedule(3, () => fired.push("cancelled"));
    timers.schedule(1, () => {
      fired.push("early");
      cancelled.cancel();
    });
    timers.advance(3);
    assert.deepEqual(fired, ["early", "late"]);
    assert.equal(cancelled.active, false);
  });

  test("refuses a negative delay and a repeating timer without delay", () => {
    const timers = new Timers();
    assert.throws(() => timers.schedule(-1, mock.fn()), RangeError);
    assert.throws(() => timers.schedule(0, mock.fn(), { repeat: true }), RangeError);
  });
});
