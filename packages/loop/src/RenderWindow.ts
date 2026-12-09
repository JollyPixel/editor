// Import Internal Dependencies
import type { FrameSchedule } from "./FrameSchedule.ts";
import type { FrameScheduler } from "./FrameScheduler.ts";

// CONSTANTS
const kMissFactor = 1.5;

export class RenderWindow {
  #scheduler: FrameScheduler;
  #duration: number;

  #time = 0;
  #rendered = 0;
  #missed = 0;
  #cost = 0;

  constructor(
    scheduler: FrameScheduler,
    duration: number
  ) {
    this.#scheduler = scheduler;
    this.#duration = duration;
  }

  add(
    schedule: FrameSchedule,
    period: number,
    costMs = 0
  ): boolean {
    this.#time += schedule.unscaledDelta;
    if (schedule.render) {
      this.#rendered++;
      this.#cost += costMs;
      if (schedule.unscaledRenderDelta > this.#interval(period) * kMissFactor) {
        this.#missed++;
      }
    }

    return this.#time >= this.#duration;
  }

  misses(
    ratio: number
  ): boolean {
    return this.#missed > 0 && this.#missed >= this.#rendered * ratio;
  }

  loads(
    ratio: number,
    period: number
  ): boolean {
    return this.#rendered > 0 &&
      this.#cost / this.#rendered >= this.#interval(period) * ratio;
  }

  clear(): void {
    this.#time = 0;
    this.#rendered = 0;
    this.#missed = 0;
    this.#cost = 0;
  }

  #interval(
    period: number
  ): number {
    return Math.max(period, 1000 / this.#scheduler.maxFps);
  }
}
