// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { FrameSchedule } from "./FrameSchedule.ts";
import type { FrameScheduler } from "./FrameScheduler.ts";
import { RenderWindow } from "./RenderWindow.ts";

export type FrameCadenceState = "display" | "throttled" | "overloaded";

export interface FrameCadenceOptions {
  /**
   * Refresh rate of the display in Hz. Defaults to `null`, which uses the
   * fastest frame rate measured since the last reset.
   */
  displayFps?: number | null;
  /**
   * Measurement window in ms. Defaults to 2000.
   */
  window?: number;
  /**
   * Share of rendered frames that must miss their refresh within one window
   * to report an overload. Defaults to 0.25.
   */
  missRatio?: number;
  /**
   * Share of the render interval the average cost of a rendered frame may
   * fill before reporting an overload. Defaults to 0.8.
   */
  loadRatio?: number;
}

export interface FrameCadenceChange {
  state: FrameCadenceState;
  refreshFps: number;
  displayFps: number;
}

export type FrameCadenceEvents = {
  change: (payload: FrameCadenceChange) => void;
};

// CONSTANTS
const kThrottleRatio = 1.1;

export class FrameCadence extends Emitter<FrameCadenceEvents> {
  #scheduler: FrameScheduler;
  #window: RenderWindow;
  #missRatio: number;
  #loadRatio: number;
  #fixedPeriod: number | null = null;
  #fastestPeriod = Infinity;

  #state: FrameCadenceState = "display";
  #candidate: FrameCadenceState = "display";

  constructor(
    scheduler: FrameScheduler,
    options: FrameCadenceOptions = {}
  ) {
    super();
    const {
      displayFps = null,
      window = 2000,
      missRatio = 0.25,
      loadRatio = 0.8
    } = options;

    if (!(window > 0 && Number.isFinite(window))) {
      throw new RangeError(`window must be a finite number > 0, got ${window}`);
    }
    for (const [name, value] of [
      ["missRatio", missRatio],
      ["loadRatio", loadRatio]
    ] as const) {
      if (!(value > 0 && value <= 1)) {
        throw new RangeError(`${name} must be in (0, 1], got ${value}`);
      }
    }

    this.#scheduler = scheduler;
    this.#window = new RenderWindow(scheduler, window);
    this.#missRatio = missRatio;
    this.#loadRatio = loadRatio;
    this.displayFps = displayFps;
  }

  get state(): FrameCadenceState {
    return this.#state;
  }

  get displayFps(): number | null {
    const period = this.#displayPeriod;

    return period === Infinity ? null : 1000 / period;
  }

  set displayFps(
    value: number | null
  ) {
    if (value !== null && !(value > 0 && Number.isFinite(value))) {
      throw new RangeError(`displayFps must be a finite number > 0 or null, got ${value}`);
    }

    this.#fixedPeriod = value === null ? null : 1000 / value;
  }

  get #displayPeriod(): number {
    return this.#fixedPeriod ?? this.#fastestPeriod;
  }

  observe(
    schedule: FrameSchedule,
    costMs: number
  ): void {
    const period = this.#scheduler.refreshPeriod;
    if (period === null || !this.#window.add(schedule, period, costMs)) {
      return;
    }

    this.#fastestPeriod = Math.min(this.#fastestPeriod, period);
    const state = this.#classify(period);
    this.#window.clear();
    const confirmed = state === this.#candidate;
    this.#candidate = state;
    if (!confirmed || state === this.#state) {
      return;
    }

    this.#state = state;
    this.emit("change", {
      state,
      refreshFps: 1000 / period,
      displayFps: 1000 / this.#displayPeriod
    });
  }

  reset(): void {
    this.#fastestPeriod = Infinity;
    this.#state = "display";
    this.#candidate = "display";
    this.#window.clear();
  }

  #classify(
    period: number
  ): FrameCadenceState {
    if (
      this.#window.misses(this.#missRatio) ||
      this.#window.loads(this.#loadRatio, period)
    ) {
      return "overloaded";
    }

    return period > this.#displayPeriod * kThrottleRatio ? "throttled" : "display";
  }
}
