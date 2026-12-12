// Import Internal Dependencies
import type { MetricDefinition } from "../metrics/MetricDefinition.ts";
import type { StatsFrame } from "../metrics/StatsFeed.ts";
import {
  toChromeTrace,
  type ChromeTrace
} from "./chromeTrace.ts";
import {
  summarizeCapture,
  type CaptureSummary
} from "./summarizeCapture.ts";

// CONSTANTS
export const CAPTURE_VERSION = 1;
export const DEFAULT_SPAN_TRACK = "Main";

export type CaptureMetric = Readonly<Pick<MetricDefinition, "id" | "label" | "unit" | "group" | "better">>;

export interface CaptureSample {
  readonly time: number;
  readonly values: Readonly<Record<string, number>>;
}

export type CaptureSpanArgs = Readonly<Record<string, number | string>>;

export interface CaptureSpanData {
  readonly name: string;
  readonly track?: string;
  readonly start: number;
  readonly duration: number;
  readonly args?: CaptureSpanArgs;
}

export interface CaptureSpan extends CaptureSpanData {
  readonly track: string;
}

export interface CaptureData {
  startedAt: number;
  metrics: readonly CaptureMetric[];
  samples: readonly CaptureSample[];
  frames: readonly StatsFrame[];
  spans: readonly CaptureSpanData[];
}

export interface CaptureJSON {
  version: typeof CAPTURE_VERSION;
  startedAt: string;
  metrics: readonly CaptureMetric[];
  samples: readonly CaptureSample[];
  frames: readonly StatsFrame[];
  spans: readonly CaptureSpan[];
}

export class Capture {
  readonly startedAt: number;
  readonly metrics: readonly CaptureMetric[];
  readonly samples: readonly CaptureSample[];
  readonly frames: readonly StatsFrame[];
  readonly spans: readonly CaptureSpan[];

  constructor(
    data: CaptureData
  ) {
    let previous = 0;
    for (const sample of data.samples) {
      if (!Number.isFinite(sample.time) || sample.time < previous) {
        throw new Error("Capture samples must be in time order from 0");
      }
      previous = sample.time;
    }

    this.startedAt = data.startedAt;
    this.metrics = Object.freeze(data.metrics.map(freezeMetric));
    this.samples = Object.freeze(data.samples.map((sample) => Object.freeze({
      time: sample.time,
      values: Object.freeze({ ...sample.values })
    })));
    this.frames = Object.freeze(data.frames
      .map((frame, index) => freezeInterval(frame, `frame ${index}`))
      .toSorted((left, right) => left.start - right.start));
    this.spans = Object.freeze(data.spans.map(freezeSpan));
  }

  get duration(): number {
    let duration = this.samples.at(-1)?.time ?? 0;
    for (const interval of [...this.frames, ...this.spans]) {
      duration = Math.max(duration, interval.start + interval.duration);
    }

    return duration;
  }

  metricValues(
    id: string
  ): number[] {
    return this.samples
      .map((sample) => sample.values[id])
      .filter((value) => value !== undefined);
  }

  frameDurations(): number[] {
    return this.frames.map((frame) => frame.duration);
  }

  summary(): CaptureSummary {
    return summarizeCapture(this);
  }

  slowestSpans(
    count: number,
    track?: string
  ): CaptureSpan[] {
    return this.spans
      .filter((span) => track === undefined || span.track === track)
      .toSorted((left, right) => right.duration - left.duration)
      .slice(0, Math.max(0, count));
  }

  toJSON(): CaptureJSON {
    return {
      version: CAPTURE_VERSION,
      startedAt: new Date(this.startedAt).toISOString(),
      metrics: this.metrics,
      samples: this.samples,
      frames: this.frames,
      spans: this.spans
    };
  }

  toChromeTrace(
    processName = "JollyPixel"
  ): ChromeTrace {
    return toChromeTrace(this, processName);
  }
}

function freezeMetric(
  metric: CaptureMetric
): CaptureMetric {
  const { id, label, unit, group, better } = metric;

  return Object.freeze({ id, label, unit, group, better });
}

function freezeInterval(
  interval: StatsFrame,
  label: string
): StatsFrame {
  const { start, duration } = interval;
  if (!Number.isFinite(start) || start < 0) {
    throw new Error(`Capture ${label} must start at a finite time from 0`);
  }
  if (!Number.isFinite(duration) || duration < 0) {
    throw new Error(`Capture ${label} must have a finite duration from 0`);
  }

  return Object.freeze({ start, duration });
}

function freezeSpan(
  span: CaptureSpanData,
  index: number
): CaptureSpan {
  const { name, track, args } = span;

  return Object.freeze({
    name,
    track: track ?? DEFAULT_SPAN_TRACK,
    ...freezeInterval(span, `span ${index}`),
    args: args === undefined ? undefined : Object.freeze({ ...args })
  });
}
