// Import Internal Dependencies
import type { MetricDirection } from "../metrics/MetricDefinition.ts";
import type { Capture } from "./Capture.ts";

// CONSTANTS
const kPercentile = 95;

export interface MetricSummary {
  readonly mean: number;
  readonly p95: number;
  readonly worst: number;
  readonly count: number;
}

export interface CaptureSummary {
  readonly duration: number;
  readonly frames: MetricSummary | null;
  readonly metrics: Readonly<Record<string, MetricSummary>>;
}

export function summarizeCapture(
  capture: Capture
): CaptureSummary {
  const metrics: Record<string, MetricSummary> = {};
  for (const metric of capture.metrics) {
    const summary = summarize(capture.metricValues(metric.id), metric.better);
    if (summary !== null) {
      metrics[metric.id] = summary;
    }
  }

  return Object.freeze({
    duration: capture.duration,
    frames: summarize(capture.frameDurations(), "lower"),
    metrics: Object.freeze(metrics)
  });
}

export function summarize(
  values: readonly number[],
  better: MetricDirection = "lower"
): MetricSummary | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = values.toSorted((left, right) => left - right);
  const rank = Math.max(0, Math.ceil((kPercentile * sorted.length) / 100) - 1);
  const index = better === "higher" ? sorted.length - 1 - rank : rank;
  let sum = 0;
  for (const value of sorted) {
    sum += value;
  }

  return Object.freeze({
    mean: sum / sorted.length,
    p95: sorted[index],
    worst: better === "higher" ? sorted[0] : sorted[sorted.length - 1],
    count: sorted.length
  });
}
