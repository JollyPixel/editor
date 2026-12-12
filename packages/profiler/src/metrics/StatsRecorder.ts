// Import Internal Dependencies
import {
  FPS_METRIC,
  MS_METRIC,
  WORST_MS_METRIC,
  heapMetric,
  type StatsPerformance
} from "./frameMetrics.ts";
import type {
  MetricDefinition,
  MetricSource
} from "./MetricDefinition.ts";
import { MetricSeries } from "./MetricSeries.ts";
import type {
  StatsFeed,
  StatsFrameListener,
  StatsListener,
  StatsSnapshot
} from "./StatsFeed.ts";

// CONSTANTS
const kDefaultHistorySize = 60;
const kDefaultRefreshInterval = 250;

export interface StatsRecorderOptions {
  /**
   * Maximum snapshots retained for each metric.
   */
  historySize?: number;
  /**
   * Refresh window duration in milliseconds.
   */
  refreshInterval?: number;
  /**
   * Injectable timing and memory source for headless use and tests.
   */
  performance?: StatsPerformance;
}

export class StatsRecorder implements StatsFeed {
  readonly #historySize: number;
  readonly #refreshInterval: number;
  readonly #performance: StatsPerformance;
  readonly #metrics = new Map<string, MetricSeries>();
  readonly #listeners = new Set<StatsListener>();
  readonly #frameListeners = new Set<StatsFrameListener>();

  #beginTime: number | null = null;
  #windowStart: number | null;
  #lastEnd = 0;
  #frames = 0;
  #revision = 0;

  constructor(
    options: StatsRecorderOptions = {}
  ) {
    this.#historySize = positiveInteger(
      options.historySize,
      kDefaultHistorySize
    );
    this.#refreshInterval = positiveNumber(
      options.refreshInterval,
      kDefaultRefreshInterval
    );
    this.#performance = options.performance ?? globalThis.performance;
    this.#windowStart = this.#performance.now();

    this.addMetric(FPS_METRIC);
    this.addMetric(MS_METRIC);
    this.addMetric(WORST_MS_METRIC);

    const heap = heapMetric(this.#performance);
    if (heap !== null) {
      this.addMetric(heap);
    }
  }

  get revision(): number {
    return this.#revision;
  }

  get definitions(): readonly MetricDefinition[] {
    return Array.from(
      this.#metrics.values(),
      (series) => series.definition
    );
  }

  begin(): void {
    this.#beginTime = this.#performance.now();
  }

  end(): number {
    if (this.#beginTime === null) {
      return 0;
    }

    const start = this.#beginTime;
    const now = this.#performance.now();
    const duration = Math.max(
      0,
      now - start
    );
    this.#beginTime = null;
    this.#push(MS_METRIC.id, duration);
    this.#push(WORST_MS_METRIC.id, duration);
    for (const listener of this.#frameListeners) {
      listener({ start, duration });
    }
    if (this.#windowStart === null) {
      this.#windowStart = now;

      return duration;
    }

    this.#frames++;
    this.#lastEnd = now;
    if (now - this.#windowStart >= this.#refreshInterval) {
      this.#closeWindow(now);
    }

    return duration;
  }

  skipGap(): void {
    if (this.#frames > 0) {
      this.#closeWindow(this.#lastEnd);
    }
    this.#windowStart = null;
  }

  track(
    id: string,
    value: number
  ): void {
    if (!this.#metrics.has(id)) {
      throw new Error(`Unknown stats metric: ${id}`);
    }
    if (!Number.isFinite(value)) {
      return;
    }

    this.#push(id, value);
  }

  addMetric(
    definition: MetricDefinition
  ): () => void {
    if (definition.id === "") {
      throw new Error("Stats metric id cannot be empty");
    }
    if (this.#metrics.has(definition.id)) {
      throw new Error(`Stats metric already exists: ${definition.id}`);
    }

    const series = new MetricSeries(
      freezeDefinition(definition),
      this.#historySize
    );
    this.#metrics.set(definition.id, series);
    this.#revision++;

    return () => {
      if (this.#metrics.get(definition.id) === series) {
        this.removeMetric(definition.id);
      }
    };
  }

  addSource(
    source: MetricSource
  ): () => void {
    const removals: (() => void)[] = [];
    try {
      for (const definition of source.metrics) {
        removals.push(this.addMetric(definition));
      }
    }
    catch (error) {
      release(removals);

      throw error;
    }

    return () => release(removals);
  }

  removeMetric(
    id: string
  ): boolean {
    const removed = this.#metrics.delete(id);
    if (removed) {
      this.#revision++;
    }

    return removed;
  }

  snapshot(): StatsSnapshot {
    const snapshot: StatsSnapshot = {};
    for (const [id, series] of this.#metrics) {
      snapshot[id] = series.current;
    }

    return snapshot;
  }

  history(
    id: string
  ): number[] {
    return this.#metrics.get(id)?.history() ?? [];
  }

  subscribe(
    listener: StatsListener
  ): () => void {
    this.#listeners.add(listener);

    return () => this.#listeners.delete(listener);
  }

  subscribeFrames(
    listener: StatsFrameListener
  ): () => void {
    this.#frameListeners.add(listener);

    return () => this.#frameListeners.delete(listener);
  }

  #closeWindow(
    end: number
  ): void {
    const elapsed = end - (this.#windowStart ?? end);
    if (elapsed > 0) {
      this.#push(
        FPS_METRIC.id,
        (this.#frames * 1000) / elapsed
      );
    }
    this.#flush(end);
  }

  #flush(
    now: number
  ): void {
    for (const series of this.#metrics.values()) {
      series.flush();
    }

    this.#windowStart = now;
    this.#frames = 0;
    const snapshot = this.snapshot();
    for (const listener of this.#listeners) {
      listener(snapshot);
    }
  }

  #push(
    id: string,
    value: number
  ): void {
    this.#metrics.get(id)?.add(value);
  }
}

function freezeDefinition(
  definition: MetricDefinition
): MetricDefinition {
  const frozen = { ...definition };
  if (frozen.palette !== undefined) {
    frozen.palette = Object.freeze({ ...frozen.palette });
  }

  return Object.freeze(frozen);
}

function release(
  removals: readonly (() => void)[]
): void {
  for (const remove of removals) {
    remove();
  }
}

function positiveInteger(
  value: number | undefined,
  fallback: number
): number {
  return value === undefined || !Number.isInteger(value) || value <= 0
    ? fallback
    : value;
}

function positiveNumber(
  value: number | undefined,
  fallback: number
): number {
  return value === undefined || !Number.isFinite(value) || value <= 0
    ? fallback
    : value;
}
