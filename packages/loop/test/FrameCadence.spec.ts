// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FrameCadence,
  FrameScheduler,
  type FrameCadenceChange,
  type FrameCadenceOptions,
  type FrameSchedulerOptions
} from "../src/index.ts";

// CONSTANTS
const kFrame = 1000 / 60;

interface Tape {
  durationMs: number;
  period?: number;
  missEvery?: number;
  costMs?: number;
}

function harness(
  options: FrameCadenceOptions = {},
  schedulerOptions: FrameSchedulerOptions = {}
) {
  const scheduler = new FrameScheduler(schedulerOptions);
  const cadence = new FrameCadence(scheduler, options);
  const changes: FrameCadenceChange[] = [];
  let now = 0;

  cadence.on("change", (payload) => changes.push(payload));
  cadence.observe(scheduler.advance(now), 0);

  function play(
    tape: Tape
  ): void {
    const {
      durationMs,
      period = kFrame,
      missEvery = 0,
      costMs = 2
    } = tape;
    const end = now + durationMs;
    for (let frame = 1; now < end; frame++) {
      const missed = missEvery > 0 && frame % missEvery === 0;
      now += missed ? 2 * period : period;
      cadence.observe(scheduler.advance(now), costMs);
    }
  }

  return {
    cadence,
    changes,
    play
  };
}

function rounded(
  changes: FrameCadenceChange[]
) {
  return changes.map(({ state, refreshFps, displayFps }) => [
    state,
    Math.round(refreshFps),
    Math.round(displayFps)
  ]);
}

describe("Loop.FrameCadence", () => {
  test("reports throttled when frames slow to half the display rate while work stays light", () => {
    const { cadence, changes, play } = harness();

    play({ durationMs: 3000 });
    play({ durationMs: 8000, period: 2 * kFrame });

    assert.strictEqual(cadence.state, "throttled");
    assert.deepStrictEqual(rounded(changes), [["throttled", 30, 60]]);
  });

  test("reports overloaded when the frame cost fills the frame", () => {
    const { cadence, changes, play } = harness();

    play({ durationMs: 3000 });
    play({ durationMs: 8000, period: 2 * kFrame, costMs: 30 });

    assert.strictEqual(cadence.state, "overloaded");
    assert.deepStrictEqual(rounded(changes), [["overloaded", 30, 60]]);
  });

  test("measures the frame cost against the maxFps interval", () => {
    const { cadence, changes, play } = harness({}, { maxFps: 30 });

    play({ durationMs: 8000, costMs: 20 });

    assert.strictEqual(cadence.state, "display");
    assert.deepStrictEqual(changes, []);
  });

  test("reports overloaded when the frame cost fills the maxFps interval", () => {
    const { cadence, changes, play } = harness({}, { maxFps: 30 });

    play({ durationMs: 8000, costMs: 30 });

    assert.strictEqual(cadence.state, "overloaded");
    assert.deepStrictEqual(rounded(changes), [["overloaded", 60, 60]]);
  });

  test("reports overloaded when a quarter of rendered frames miss their refresh", () => {
    const { cadence, changes, play } = harness();

    play({ durationMs: 8000, missEvery: 3 });

    assert.strictEqual(cadence.state, "overloaded");
    assert.deepStrictEqual(rounded(changes), [["overloaded", 60, 60]]);
  });

  test("ignores a state that lasts a single window", () => {
    const { cadence, changes, play } = harness();

    play({ durationMs: 3000 });
    play({ durationMs: 2000, missEvery: 3 });
    play({ durationMs: 6000 });

    assert.strictEqual(cadence.state, "display");
    assert.deepStrictEqual(changes, []);
  });

  test("returns to display when the frame rate recovers", () => {
    const { cadence, changes, play } = harness();

    play({ durationMs: 3000 });
    play({ durationMs: 8000, period: 2 * kFrame });
    play({ durationMs: 8000 });

    assert.strictEqual(cadence.state, "display");
    assert.deepStrictEqual(
      changes.map(({ state }) => state),
      ["throttled", "display"]
    );
  });

  test("reads a cadence throttled from the first frame as the display rate", () => {
    const { cadence, play } = harness();

    play({ durationMs: 8000, period: 2 * kFrame });

    assert.strictEqual(cadence.state, "display");
    assert.ok(Math.abs((cadence.displayFps ?? 0) - 30) < 0.1);
  });

  test("a known displayFps reports a throttle from the first frame", () => {
    const { cadence, changes, play } = harness({ displayFps: 60 });

    play({ durationMs: 8000, period: 2 * kFrame });

    assert.strictEqual(cadence.state, "throttled");
    assert.deepStrictEqual(rounded(changes), [["throttled", 30, 60]]);
  });

  test("reset() forgets the measured display rate", () => {
    const { cadence, changes, play } = harness();

    play({ durationMs: 3000 });
    cadence.reset();
    play({ durationMs: 8000, period: 2 * kFrame });

    assert.strictEqual(cadence.state, "display");
    assert.deepStrictEqual(changes, []);
  });

  test("reset() keeps a displayFps that was set", () => {
    const { cadence } = harness({ displayFps: 144 });

    cadence.reset();

    assert.strictEqual(cadence.displayFps, 144);
  });

  test("setting displayFps to null goes back to the measured rate", () => {
    const { cadence, play } = harness({ displayFps: 144 });

    play({ durationMs: 3000 });
    cadence.displayFps = null;

    assert.ok(Math.abs((cadence.displayFps ?? 0) - 60) < 0.1);
  });

  test("rejects out of range options", () => {
    const scheduler = new FrameScheduler();

    assert.throws(() => new FrameCadence(scheduler, { window: 0 }), RangeError);
    assert.throws(() => new FrameCadence(scheduler, { missRatio: 0 }), RangeError);
    assert.throws(() => new FrameCadence(scheduler, { loadRatio: 1.5 }), RangeError);
    assert.throws(() => new FrameCadence(scheduler, { displayFps: Infinity }), RangeError);
    assert.throws(
      () => {
        new FrameCadence(scheduler).displayFps = -1;
      },
      RangeError
    );
  });
});
