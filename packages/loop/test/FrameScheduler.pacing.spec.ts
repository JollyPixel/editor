// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  assertClose,
  FRAME_60,
  randomBetween,
  replay
} from "./helpers/tapes.ts";

// CONSTANTS
const kWarmupFrames = 8;
const kSnapTolerance = 2;

function jittered(
  hz: number,
  jitter = 0.75,
  frames = 3600
): number[] {
  const random = randomBetween(42);
  let previous = 0;

  return Array.from({ length: frames }, (_, index) => {
    const timestamp = ((index + 1) * 1000 / hz) + random(-jitter, jitter);
    const delta = timestamp - previous;
    previous = timestamp;

    return delta;
  });
}

describe("Loop.FrameScheduler pacing", () => {
  test("a jittery display at the step rate runs one step every frame", () => {
    const { schedules } = replay(jittered(60));

    assert.ok(schedules.every(({ steps, snapped }) => steps === 1 && !snapped));
  });

  test("refreshPeriod is unknown until eight frame deltas are measured", () => {
    const deltas = jittered(60, 0, 8);

    assert.equal(replay(deltas.slice(1)).scheduler.refreshPeriod, null);
    assertClose(replay(deltas).scheduler.refreshPeriod, FRAME_60);
  });

  test("refreshPeriod measures the display cadence through missed frames", () => {
    const deltas = jittered(60, 0.5, 64)
      .map((delta, index) => (index % 5 === 0 ? delta * 2 : delta));

    assertClose(replay(deltas).scheduler.refreshPeriod, FRAME_60, 0.2);
  });

  test("refreshPeriod follows the display to another refresh rate", () => {
    const { scheduler } = replay([]);
    let now = 0;

    for (const hz of [120, 60, 144]) {
      for (const delta of jittered(hz, 0.5, 64)) {
        now += delta;
        scheduler.advance(now);
      }
      assertClose(scheduler.refreshPeriod, 1000 / hz, 0.1);
    }
  });

  test("snapping locks a 59.94Hz display to one step per frame", () => {
    const { schedules } = replay(jittered(59.94), { snapTolerance: kSnapTolerance });

    for (const { steps, snapped, unscaledDelta } of schedules.slice(kWarmupFrames)) {
      assert.deepEqual([steps, snapped, unscaledDelta], [1, true, FRAME_60]);
    }
  });

  test("snapping repeats the same steps every two frames", () => {
    for (const [hz, timeScale, stepsPerPair] of [
      [120, 1, 1],
      [60, 0.5, 1],
      [30, 1, 4]
    ]) {
      const { schedules } = replay(jittered(hz), { snapTolerance: kSnapTolerance, timeScale });
      const steady = schedules.slice(kWarmupFrames).map(({ steps }) => steps);

      assert.ok(
        steady.slice(1).every((steps, index) => steps + steady[index] === stepsPerPair),
        `${hz}Hz at timeScale ${timeScale}`
      );
    }
  });

  test("snapping keeps the phase when scaled frames and steps do not line up", () => {
    for (const timeScale of [0, 0.7]) {
      const { scheduler } = replay(jittered(60), { snapTolerance: kSnapTolerance, timeScale });

      assert.equal(scheduler.phaseShift, FRAME_60 / 2, `timeScale ${timeScale}`);
    }
  });

  test("snapping turns a missed refresh into two steps, and leaves other deltas alone", () => {
    const deltas = jittered(60, 0.5, 32);
    deltas[12] = 25;
    deltas[13] = 1;
    deltas[20] += FRAME_60;
    const { schedules } = replay(deltas, { snapTolerance: kSnapTolerance });

    assert.deepEqual([schedules[12].snapped, schedules[12].unscaledDelta], [false, 25]);
    assert.deepEqual([schedules[13].snapped, schedules[13].unscaledDelta], [false, 1]);
    assert.equal(schedules[14].snapped, true);
    assert.equal(schedules[20].unscaledDelta, 2 * FRAME_60);
    assert.deepEqual(
      schedules.slice(14).map(({ steps }) => steps),
      schedules.slice(14).map((_, index) => (index === 6 ? 2 : 1))
    );
  });
});
