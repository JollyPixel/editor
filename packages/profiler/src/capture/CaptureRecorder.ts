// Import Internal Dependencies
import {
  Capture,
  type CaptureMetric,
  type CaptureSample
} from "./Capture.ts";
import type { MetricDefinition } from "../metrics/MetricDefinition.ts";
import type {
  StatsRecorder,
  StatsSnapshot
} from "../metrics/StatsRecorder.ts";

// CONSTANTS
const kSystemClock: CaptureClock = Object.freeze({
  now: () => performance.now(),
  epoch: () => Date.now()
});

export interface CaptureClock {
  now(): number;
  epoch(): number;
}

export interface CaptureRecorderOptions {
  /**
   * @default performance.now() and Date.now()
   */
  clock?: CaptureClock;
}

interface Recording {
  startedAt: number;
  origin: number;
  revision: number;
  metrics: Map<string, CaptureMetric>;
  samples: CaptureSample[];
  unsubscribe: () => void;
}

export class CaptureRecorder {
  readonly #stats: StatsRecorder;
  readonly #clock: CaptureClock;
  #recording: Recording | null = null;

  constructor(
    stats: StatsRecorder,
    options: CaptureRecorderOptions = {}
  ) {
    this.#stats = stats;
    this.#clock = options.clock ?? kSystemClock;
  }

  get recording(): boolean {
    return this.#recording !== null;
  }

  get elapsed(): number {
    const recording = this.#recording;

    return recording === null ? 0 : Math.max(0, this.#clock.now() - recording.origin);
  }

  get sampleCount(): number {
    return this.#recording?.samples.length ?? 0;
  }

  start(): void {
    if (this.#recording !== null) {
      return;
    }

    const recording: Recording = {
      startedAt: this.#clock.epoch(),
      origin: this.#clock.now(),
      revision: -1,
      metrics: new Map(),
      samples: [],
      unsubscribe: () => undefined
    };
    this.#recording = recording;
    recording.unsubscribe = this.#stats.subscribe(
      (snapshot) => this.#record(recording, snapshot)
    );
  }

  stop(): Capture {
    const recording = this.#recording;
    if (recording === null) {
      throw new Error("No capture is recording");
    }

    recording.unsubscribe();
    this.#recording = null;

    return new Capture({
      startedAt: recording.startedAt,
      metrics: [...recording.metrics.values()],
      samples: recording.samples
    });
  }

  dispose(): void {
    this.#recording?.unsubscribe();
    this.#recording = null;
  }

  #record(
    recording: Recording,
    snapshot: StatsSnapshot
  ): void {
    if (recording.revision !== this.#stats.revision) {
      recording.revision = this.#stats.revision;
      for (const definition of this.#stats.definitions) {
        if (!recording.metrics.has(definition.id)) {
          recording.metrics.set(definition.id, describeMetric(definition));
        }
      }
    }

    recording.samples.push({
      time: Math.max(0, this.#clock.now() - recording.origin),
      values: { ...snapshot }
    });
  }
}

function describeMetric(
  definition: MetricDefinition
): CaptureMetric {
  const { id, label, unit, group } = definition;

  return {
    id,
    label,
    ...(unit === undefined ? {} : { unit }),
    ...(group === undefined ? {} : { group })
  };
}
