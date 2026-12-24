// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FrameScheduler,
  type FrameSchedule,
  type FrameSchedulerOptions
} from "../src/index.ts";
import { scenarios } from "../fixtures/scenarios.ts";
import {
  assertClose,
  FRAME_60,
  replay
} from "./helpers/tapes.ts";

function digits(
  schedules: FrameSchedule[],
  key: "steps" | "render" | "clamped" | "panicked"
): string {
  return schedules.map((schedule) => Number(schedule[key])).join("");
}

function readState(
  scheduler: FrameScheduler
) {
  const { time, elapsed, accumulator, droppedTime, phaseShift, frameCount, refreshPeriod } = scheduler;

  return { time, elapsed, accumulator, droppedTime, phaseShift, frameCount, refreshPeriod };
}

describe("Loop.FrameScheduler", () => {
  test("exposes the documented defaults", () => {
    const scheduler = new FrameScheduler();

    assert.equal(scheduler.fixedFps, 60);
    assert.equal(scheduler.fixedDelta, FRAME_60);
    assert.equal(scheduler.maxFps, Infinity);
    assert.equal(scheduler.maxFrameDelta, 250);
    assert.equal(scheduler.maxStepsPerFrame, 5);
    assert.equal(scheduler.timeScale, 1);
    assert.equal(scheduler.snapTolerance, 0);
    assert.equal(scheduler.refreshPeriod, null);
  });

  test("the first frame reports no elapsed time, renders, and starts half a step in", () => {
    const scheduler = new FrameScheduler();

    assert.deepEqual(scheduler.advance(1_000_000), {
      rawDelta: 0,
      unscaledDelta: 0,
      frameDelta: 0,
      renderDelta: 0,
      unscaledRenderDelta: 0,
      fixedDelta: FRAME_60,
      steps: 0,
      alpha: 0.5,
      render: true,
      clamped: false,
      snapped: false,
      panicked: false,
      droppedMs: 0
    });
    assert.equal(scheduler.elapsed, 0);
    assert.equal(scheduler.phaseShift, FRAME_60 / 2);
  });

  test("a backwards timestamp yields a zero delta, never negative time", () => {
    const { schedules: [schedule], scheduler } = replay([-500]);

    assert.partialDeepStrictEqual(schedule, { rawDelta: 0, frameDelta: 0, steps: 0 });
    assert.equal(scheduler.elapsed, 0);
  });

  test("fixedFps drives fixedDelta", () => {
    const scheduler = new FrameScheduler({ fixedFps: 10 });
    assert.equal(scheduler.fixedDelta, 100);

    scheduler.fixedFps = 50;
    assert.equal(scheduler.fixedDelta, 20);
  });

  test("rejects out of range options", () => {
    const invalid: [FrameSchedulerOptions, string][] = [
      [{ fixedFps: 0 }, "fixedFps must be a finite number > 0, got 0"],
      [{ fixedFps: Infinity }, "fixedFps must be a finite number > 0, got Infinity"],
      [{ maxFps: -1 }, "maxFps must be a number > 0, got -1"],
      [{ maxFrameDelta: NaN }, "maxFrameDelta must be a finite number > 0, got NaN"],
      [{ maxStepsPerFrame: 0 }, "maxStepsPerFrame must be an integer >= 1, got 0"],
      [{ maxStepsPerFrame: 1.5 }, "maxStepsPerFrame must be an integer >= 1, got 1.5"],
      [{ timeScale: -0.5 }, "timeScale must be a finite number >= 0, got -0.5"],
      [{ snapTolerance: -1 }, "snapTolerance must be a finite number >= 0, got -1"],
      [{ snapTolerance: Infinity }, "snapTolerance must be a finite number >= 0, got Infinity"]
    ];

    for (const [options, message] of invalid) {
      assert.throws(() => new FrameScheduler(options), { name: "RangeError", message });
    }
  });

  test("timeScale multiplies the frame delta before accumulating", () => {
    const { schedules, scheduler } = replay([100, 100], { timeScale: 0.5 });

    for (const schedule of schedules) {
      assert.partialDeepStrictEqual(schedule, {
        rawDelta: 100,
        unscaledDelta: 100,
        frameDelta: 50,
        steps: 3
      });
    }
    assert.equal(scheduler.elapsed, 100);
  });

  describe("lag policy", () => {
    test("clamps the raw delta to maxFrameDelta", () => {
      const { schedules } = replay([10_000], { fixedFps: 50, maxStepsPerFrame: 100 });

      assert.partialDeepStrictEqual(schedules[0], {
        rawDelta: 10_000,
        unscaledDelta: 250,
        frameDelta: 250,
        steps: 13,
        alpha: 0,
        clamped: true,
        panicked: false
      });
    });

    test("caps the steps, dropping the time beyond half a step for good", () => {
      const { schedules: [late, next], scheduler } = replay([200, 20]);

      assert.partialDeepStrictEqual(late, { steps: 5, panicked: true });
      assertClose(late.droppedMs, 200 - (5 * FRAME_60));
      assertClose(late.alpha, 0.5);
      assert.partialDeepStrictEqual(next, { steps: 1, panicked: false, droppedMs: 0 });
      assert.equal(scheduler.droppedTime, late.droppedMs);
    });

    test("the step budget grows with a timeScale above 1 only", () => {
      const cases: [FrameSchedulerOptions, delta: number, steps: number, panicked: boolean][] = [
        [{ fixedFps: 50, timeScale: 8 }, 20, 8, false],
        [{ maxStepsPerFrame: 2, timeScale: 2 }, 100, 4, true],
        [{ maxStepsPerFrame: 1, timeScale: 1.5 }, 100, 2, true],
        [{ timeScale: 0.5 }, 200, 5, true]
      ];

      for (const [options, delta, steps, panicked] of cases) {
        const { schedules } = replay([delta], options);

        assert.partialDeepStrictEqual(schedules[0], { steps, panicked }, JSON.stringify(options));
      }
    });
  });

  describe("render capping", () => {
    test("paces evenly, and renderDelta carries the time of skipped frames", () => {
      const frame = 1000 / 144;
      const { schedules } = replay(Array.from({ length: 11 }, () => frame), { maxFps: 60 });

      assert.equal(digits(schedules, "render"), "01001010010");
      for (const [index, frames] of [1, 2, 1, 2, 3, 1, 2, 1, 2, 3, 1].entries()) {
        assertClose(schedules[index].renderDelta, frames * frame);
      }
    });

    test("a cap at the display rate renders every jittery frame", () => {
      const deltas = Array.from({ length: 600 }, (_, index) => (index % 2 === 0 ? 16.6 : 16.733));
      const { schedules } = replay(deltas, { maxFps: 60 });

      assert.ok(schedules.every(({ render }) => render));
    });

    test("neither a long frame nor a new maxFps leaves a render owed", () => {
      const { schedules } = replay([240, 16, 16, 16], { maxFps: 10 });
      const { scheduler } = replay([60], { maxFps: 10 });

      scheduler.maxFps = 10;

      assert.equal(digits(schedules, "render"), "1001");
      assert.equal(scheduler.advance(90).render, false);
    });

    test("unscaledRenderDelta ignores timeScale", () => {
      const { schedules } = replay([20, 20], { maxFps: 30, timeScale: 0.5 });

      assert.partialDeepStrictEqual(schedules[1], { renderDelta: 20, unscaledRenderDelta: 40 });
    });
  });

  describe("state", () => {
    test("reset() returns to the state of a new scheduler", () => {
      const options = { maxFps: 4 };
      const { scheduler } = replay(Array.from({ length: 10 }, () => 200), options);
      const fresh = new FrameScheduler(options);
      assert.ok(scheduler.droppedTime > 0 && scheduler.refreshPeriod !== null);
      assert.equal(scheduler.frameCount, 11);
      scheduler.queueSteps(2);

      scheduler.reset();

      assert.deepEqual(readState(scheduler), readState(fresh));
      assert.deepEqual(scheduler.advance(9999), fresh.advance(9999));
    });

    test("skipGap() reports a zero delta next, keeping simulation time but no owed render", () => {
      const { scheduler, schedules } = replay([20], { maxFps: 30 });
      const { time } = scheduler;
      assert.equal(schedules[0].render, false);

      scheduler.skipGap();

      assert.partialDeepStrictEqual(scheduler.advance(10_000), {
        rawDelta: 0,
        renderDelta: 0,
        unscaledRenderDelta: 0,
        clamped: false,
        render: true
      });
      assert.equal(scheduler.time, time);
      assert.equal(scheduler.advance(10_016).rawDelta, 16);
    });

    test("queueSteps() adds steps to the next frame only, and renders it", () => {
      const { scheduler } = replay([], { timeScale: 0, maxFps: 30 });

      scheduler.queueSteps(2);

      assert.partialDeepStrictEqual(scheduler.advance(5), {
        steps: 2,
        frameDelta: 2 * FRAME_60,
        unscaledDelta: 5,
        render: true
      });
      assert.partialDeepStrictEqual(scheduler.advance(10), { steps: 0, frameDelta: 0 });
      assert.equal(scheduler.time, 2 * FRAME_60);
      assert.equal(scheduler.elapsed, 2 * FRAME_60);
    });

    test("queueSteps() bypasses maxStepsPerFrame and keeps the accumulator", () => {
      const { scheduler } = replay([], { maxStepsPerFrame: 1 });

      scheduler.queueSteps(1);
      scheduler.queueSteps(2);

      assert.partialDeepStrictEqual(scheduler.advance(20), { steps: 4, panicked: false });
      assertClose(scheduler.accumulator, 20 - (FRAME_60 / 2));
      assertClose(scheduler.time, 4 * FRAME_60);
    });

    test("queueSteps() rejects a count below one or fractional", () => {
      for (const count of [0, 1.5]) {
        assert.throws(() => new FrameScheduler().queueSteps(count), {
          name: "RangeError",
          message: `count must be an integer >= 1, got ${count}`
        });
      }
    });
  });

  test("schedules each lag scenario as described", () => {
    const quiet = "000000000";
    const expected = {
      tabSwitch: ["111151111", "000010000", "000010000", 250 - (5 * FRAME_60)],
      sustainedOverload: ["5".repeat(10), "0".repeat(10), "1".repeat(10), 2000 - (50 * FRAME_60)],
      singleSlowFrame: ["111151111", quiet, quiet, 0],
      timeScaleZero: ["00000000", "00000000", "00000000", 0]
    } as const;

    for (const [name, [steps, clamped, panicked, droppedTime]] of Object.entries(expected)) {
      const { deltas, options } = scenarios[name as keyof typeof expected];
      const { schedules, scheduler } = replay(deltas, options);

      assert.equal(digits(schedules, "steps"), steps, name);
      assert.equal(digits(schedules, "clamped"), clamped, name);
      assert.equal(digits(schedules, "panicked"), panicked, name);
      assert.ok(schedules.every(({ render }) => render), name);
      assertClose(scheduler.droppedTime, droppedTime);
    }
  });

  test("runs step-less frames on a 144Hz display, and undrawn steps under a render cap", () => {
    const { deltas, options } = scenarios.fixedFasterThanRender;
    const steps = digits(replay(scenarios.highRefresh144.deltas).schedules, "steps");
    const { schedules } = replay(deltas, options);

    assert.match(steps, /^[01]{16}$/);
    assert.equal(steps.replaceAll("0", "").length, 7);
    assert.equal(digits(schedules, "steps"), "2".repeat(16));
    assert.equal(digits(schedules, "render"), "01".repeat(8));
  });
});
