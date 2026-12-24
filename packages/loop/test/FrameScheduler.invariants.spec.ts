// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FrameScheduler,
  type FrameSchedulerOptions
} from "../src/index.ts";
import { randomBetween } from "./helpers/tapes.ts";

// CONSTANTS
const kSeeds = 64;
const kFramesPerTape = 200;
const kEpsilon = 1e-9;
const kRenderEpsilon = 1e-6;

const kOptionGrid: FrameSchedulerOptions[] = [
  {},
  { fixedFps: 30 },
  { fixedFps: 120, maxStepsPerFrame: 10 },
  { fixedFps: 10, maxStepsPerFrame: 1 },
  { maxFps: 30 },
  { maxFps: 144, maxFrameDelta: 100 },
  { maxFrameDelta: 33, maxStepsPerFrame: 2 },
  { timeScale: 0.25 },
  { timeScale: 4, fixedFps: 90 },
  { timeScale: 0 },
  { snapTolerance: 2 },
  { snapTolerance: 2, timeScale: 0.5, maxFps: 60 }
];

function assertInvariants(
  options: FrameSchedulerOptions,
  seed: number
): void {
  const random = randomBetween(seed);
  const scheduler = new FrameScheduler(options);
  const maxSteps = Math.ceil(
    scheduler.maxStepsPerFrame * Math.max(scheduler.timeScale, 1)
  );
  let now = 0;
  let previousTime = 0;
  let renderedTime = 0;
  scheduler.advance(now);

  for (let frame = 0; frame < kFramesPerTape; frame++) {
    now += random(0, 1) < 0.05 ? random(40, 8000) : random(0, 40);
    const schedule = scheduler.advance(now);
    const { steps, alpha, panicked, droppedMs } = schedule;
    const { time, elapsed, accumulator, droppedTime, phaseShift } = scheduler;
    const delivered = renderedTime + schedule.renderDelta;
    const accounted = time + accumulator + droppedTime - phaseShift;

    const invariants = {
      "every number is finite": Object.values(schedule)
        .every((value) => typeof value !== "number" || Number.isFinite(value)),
      "steps is an integer within the budget": Number.isInteger(steps) &&
        steps >= 0 && steps <= maxSteps,
      "alpha is in [0, 1)": alpha >= 0 && alpha < 1,
      "less than one step is left over": accumulator < scheduler.fixedDelta,
      "time is dropped by a panic only": panicked ? droppedMs > 0 : droppedMs === 0,
      "simulation time never goes backwards": time >= previousTime,
      "renders receive all elapsed time": Math.abs(elapsed - delivered) <= kRenderEpsilon,
      "elapsed time is accounted for": Math.abs(elapsed - accounted) <= kEpsilon
    };
    const broken = Object.entries(invariants).filter(([, holds]) => !holds);
    assert.deepEqual(broken, [], `seed ${seed}, frame ${frame}`);

    previousTime = time;
    renderedTime = schedule.render ? delivered : renderedTime;
  }
}

describe("Loop.FrameScheduler invariants", () => {
  for (const options of kOptionGrid) {
    test(`hold over generated tapes with ${JSON.stringify(options)}`, () => {
      for (let seed = 1; seed <= kSeeds; seed++) {
        assertInvariants(options, seed);
      }
    });
  }
});
