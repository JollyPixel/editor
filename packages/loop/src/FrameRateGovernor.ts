// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { FrameSchedule } from "./FrameSchedule.ts";
import type { FrameScheduler } from "./FrameScheduler.ts";
import { RenderWindow } from "./RenderWindow.ts";

export interface FrameRateGovernorOptions {
  /**
   * Share of rendered frames that must miss their refresh within one window
   * to halve the render rate. Defaults to 0.25.
   */
  missRatio?: number;
  /**
   * Measurement window in ms. Defaults to 2000.
   */
  window?: number;
  /**
   * Time spent at half rate before retrying the full rate, in ms.
   * Doubles after each failed retry. Defaults to 5000.
   */
  retryDelay?: number;
  /**
   * Upper bound of the doubled `retryDelay`, in ms. Defaults to 120000.
   */
  maxRetryDelay?: number;
  /**
   * Lowest render rate halving may reach, in frames per second. Defaults to 30.
   */
  minFps?: number;
}

export type FrameRateGovernorEvents = {
  change: (payload: { halved: boolean; maxFps: number; }) => void;
};

// CONSTANTS
const kHalfRateMargin = 0.99;

export class FrameRateGovernor extends Emitter<FrameRateGovernorEvents> {
  #scheduler: FrameScheduler;
  #missRatio: number;
  #window: RenderWindow;
  #initialRetryDelay: number;
  #maxRetryDelay: number;
  #minFps: number;

  #retryDelay: number;
  #halved = false;
  #probation = false;
  #restoredFps = Infinity;
  #halvedTime = 0;

  constructor(
    scheduler: FrameScheduler,
    options: FrameRateGovernorOptions = {}
  ) {
    super();
    const {
      missRatio = 0.25,
      window = 2000,
      retryDelay = 5000,
      maxRetryDelay = 120_000,
      minFps = 30
    } = options;

    if (!(missRatio > 0 && missRatio <= 1)) {
      throw new RangeError(`missRatio must be in (0, 1], got ${missRatio}`);
    }
    for (const [name, value] of [
      ["window", window],
      ["retryDelay", retryDelay],
      ["maxRetryDelay", maxRetryDelay],
      ["minFps", minFps]
    ] as const) {
      if (!(value > 0 && Number.isFinite(value))) {
        throw new RangeError(`${name} must be a finite number > 0, got ${value}`);
      }
    }
    if (maxRetryDelay < retryDelay) {
      throw new RangeError(
        `maxRetryDelay must be >= retryDelay, got ${maxRetryDelay}`
      );
    }

    this.#scheduler = scheduler;
    this.#missRatio = missRatio;
    this.#window = new RenderWindow(scheduler, window);
    this.#initialRetryDelay = retryDelay;
    this.#maxRetryDelay = maxRetryDelay;
    this.#minFps = minFps;
    this.#retryDelay = retryDelay;
  }

  get halved(): boolean {
    return this.#halved;
  }

  observe(
    schedule: FrameSchedule
  ): void {
    const period = this.#scheduler.refreshPeriod;
    if (period === null) {
      return;
    }

    if (this.#halved) {
      this.#halvedTime += schedule.unscaledDelta;
      if (this.#halvedTime >= this.#retryDelay) {
        this.#retry();
      }

      return;
    }

    if (!this.#window.add(schedule, period)) {
      return;
    }

    if (this.#window.misses(this.#missRatio)) {
      this.#halve(period);
    }
    else if (this.#probation) {
      this.#probation = false;
      this.#retryDelay = this.#initialRetryDelay;
    }
    this.#window.clear();
  }

  reset(): void {
    if (this.#halved) {
      this.#scheduler.maxFps = this.#restoredFps;
      this.#halved = false;
    }
    this.#probation = false;
    this.#retryDelay = this.#initialRetryDelay;
    this.#window.clear();
  }

  #halve(
    period: number
  ): void {
    const halfRate = 1000 / (2 * period);
    if (
      this.#scheduler.maxFps * kHalfRateMargin <= halfRate ||
      halfRate < this.#minFps * kHalfRateMargin
    ) {
      return;
    }

    if (this.#probation) {
      this.#probation = false;
      this.#retryDelay = Math.min(this.#retryDelay * 2, this.#maxRetryDelay);
    }
    this.#restoredFps = this.#scheduler.maxFps;
    this.#scheduler.maxFps = halfRate;
    this.#halved = true;
    this.#halvedTime = 0;
    this.emit("change", {
      halved: true,
      maxFps: halfRate
    });
  }

  #retry(): void {
    this.#scheduler.maxFps = this.#restoredFps;
    this.#halved = false;
    this.#probation = true;
    this.#window.clear();
    this.emit("change", {
      halved: false,
      maxFps: this.#restoredFps
    });
  }
}
