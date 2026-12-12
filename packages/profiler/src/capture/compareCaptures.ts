// Import Internal Dependencies
import type {
  MetricDirection,
  MetricUnit
} from "../metrics/MetricDefinition.ts";
import type { Capture } from "./Capture.ts";
import { mannWhitneyPValue } from "./mannWhitney.ts";
import {
  summarize,
  type MetricSummary
} from "./summarizeCapture.ts";

// CONSTANTS
const kSignificance = 0.05;
const kMinimumCount = 5;
const kMinimumRelativeChange = 0.02;
const kFrameChangeId = "frame";

export interface MetricChange {
  readonly id: string;
  readonly label: string;
  readonly unit?: MetricUnit;
  readonly better: MetricDirection;
  readonly base: MetricSummary;
  readonly candidate: MetricSummary;
  readonly meanChange: number;
  readonly p95Change: number;
  readonly withinNoise: boolean;
}

export interface CaptureComparison {
  readonly frames: MetricChange | null;
  readonly metrics: readonly MetricChange[];
}

interface Series {
  id: string;
  label: string;
  unit?: MetricUnit;
  better: MetricDirection;
  base: number[];
  candidate: number[];
}

export function compareCaptures(
  base: Capture,
  candidate: Capture
): CaptureComparison {
  const metrics: MetricChange[] = [];
  const known = new Set(base.metrics.map((metric) => metric.id));
  for (const metric of candidate.metrics) {
    if (!known.has(metric.id)) {
      continue;
    }

    const change = compareSeries({
      id: metric.id,
      label: metric.label,
      unit: metric.unit,
      better: metric.better ?? "lower",
      base: base.metricValues(metric.id),
      candidate: candidate.metricValues(metric.id)
    });
    if (change !== null) {
      metrics.push(change);
    }
  }

  return Object.freeze({
    frames: compareSeries({
      id: kFrameChangeId,
      label: "Frame",
      unit: "ms",
      better: "lower",
      base: base.frameDurations(),
      candidate: candidate.frameDurations()
    }),
    metrics: Object.freeze(metrics)
  });
}

function compareSeries(
  series: Series
): MetricChange | null {
  const base = summarize(series.base, series.better);
  const candidate = summarize(series.candidate, series.better);
  if (base === null || candidate === null) {
    return null;
  }

  const meanChange = candidate.mean - base.mean;

  return Object.freeze({
    id: series.id,
    label: series.label,
    unit: series.unit,
    better: series.better,
    base,
    candidate,
    meanChange,
    p95Change: candidate.p95 - base.p95,
    withinNoise: base.count < kMinimumCount ||
      candidate.count < kMinimumCount ||
      Math.abs(meanChange) <= Math.abs(base.mean) * kMinimumRelativeChange ||
      mannWhitneyPValue(series.base, series.candidate) >= kSignificance
  });
}
