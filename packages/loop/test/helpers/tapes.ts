// Import Internal Dependencies
import {
  FrameScheduler,
  type FrameSchedule,
  type FrameSchedulerOptions
} from "../../src/index.ts";

// CONSTANTS
export const FRAME_60 = 1000 / 60;

export interface SteadyTape {
  durationMs: number;
  period?: number;
  missEvery?: number;
}

export function steadyDeltas(
  tape: SteadyTape
): number[] {
  const { durationMs, period = FRAME_60, missEvery = 0 } = tape;
  const deltas: number[] = [];
  let elapsed = 0;
  while (elapsed < durationMs) {
    const missed = missEvery > 0 && (deltas.length + 1) % missEvery === 0;
    const delta = missed ? 2 * period : period;
    deltas.push(delta);
    elapsed += delta;
  }

  return deltas;
}

export function randomBetween(
  seed: number
): (min: number, max: number) => number {
  let state = seed;

  return (min, max) => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;

    return min + ((state >>> 0) / 0x100000000 * (max - min));
  };
}

export function replay(
  deltas: number[],
  options: FrameSchedulerOptions = {}
): { scheduler: FrameScheduler; schedules: FrameSchedule[]; } {
  const scheduler = new FrameScheduler(options);
  let now = 0;
  scheduler.advance(now);
  const schedules = deltas.map((delta) => {
    now += delta;

    return scheduler.advance(now);
  });

  return { scheduler, schedules };
}

export function assertClose(
  actual: number | null,
  expected: number,
  epsilon = 1e-9
): void {
  if (actual === null || !(Math.abs(actual - expected) <= epsilon)) {
    throw new Error(`expected ${expected} +/- ${epsilon}, got ${actual}`);
  }
}
