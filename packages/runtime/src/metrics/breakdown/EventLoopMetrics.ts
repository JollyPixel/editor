// Import Third-party Dependencies
import type {
  MetricDefinition,
  StatsFrame,
  StatsRecorder
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import {
  BROWSER_TIMING_ENTRIES,
  parseTimedEvent,
  type TimingEntries
} from "./TimingEntries.ts";

// CONSTANTS
export const EVENT_LOOP_METRIC_GROUP = "Event loop";
const kLoopPauses = ["start", "wake", "sleep"] as const;

export type LoopPause = typeof kLoopPauses[number];

export interface EventLoopMetricsLoop {
  on(event: LoopPause, listener: () => void): unknown;
  off(event: LoopPause, listener: () => void): unknown;
}

export interface EventLoopMetricsHost {
  readonly stats: StatsRecorder;
  readonly loop: EventLoopMetricsLoop;
}

export class EventLoopMetrics {
  #lastEnd: number | null = null;
  #gapSum = 0;
  #gapCount = 0;
  #inputDelay = 0;
  #release: (() => void)[] = [];

  constructor(
    host: EventLoopMetricsHost,
    entries: TimingEntries = BROWSER_TIMING_ENTRIES
  ) {
    const metrics: MetricDefinition[] = [
      {
        id: "frameGap",
        label: "Between frames",
        group: EVENT_LOOP_METRIC_GROUP,
        unit: "ms",
        better: "lower",
        tile: false,
        sample: () => this.#drainGap()
      }
    ];
    if (entries.supports("event")) {
      metrics.push({
        id: "inputDelay",
        label: "Input delay",
        group: EVENT_LOOP_METRIC_GROUP,
        unit: "ms",
        better: "lower",
        tile: false,
        sample: () => this.#drainInputDelay()
      });
      this.#release.push(entries.observe("event", (values) => this.#onEvents(values)));
    }

    const { stats, loop } = host;
    for (const pause of kLoopPauses) {
      loop.on(pause, this.#resetGap);
      this.#release.push(() => loop.off(pause, this.#resetGap));
    }
    this.#release.push(
      stats.addSource({ metrics }),
      stats.subscribeFrames((frame) => this.#onFrame(frame))
    );
  }

  dispose(): void {
    for (const release of this.#release) {
      release();
    }
    this.#release = [];
  }

  readonly #resetGap = (): void => {
    this.#lastEnd = null;
  };

  #onFrame(
    frame: StatsFrame
  ): void {
    if (this.#lastEnd !== null) {
      this.#gapSum += Math.max(0, frame.start - this.#lastEnd);
      this.#gapCount++;
    }
    this.#lastEnd = frame.start + frame.duration;
  }

  #drainGap(): number {
    if (this.#gapCount === 0) {
      return Number.NaN;
    }

    const gap = this.#gapSum / this.#gapCount;
    this.#gapSum = 0;
    this.#gapCount = 0;

    return gap;
  }

  #drainInputDelay(): number {
    const delay = this.#inputDelay;
    this.#inputDelay = 0;

    return delay;
  }

  #onEvents(
    values: readonly unknown[]
  ): void {
    for (const value of values) {
      const event = parseTimedEvent(value);
      if (event !== null) {
        this.#inputDelay = Math.max(
          this.#inputDelay,
          event.processingStart - event.start
        );
      }
    }
  }
}
