// Import Internal Dependencies
import type { MetricDefinition } from "./MetricDefinition.ts";

// CONSTANTS
const kFrameBudgetMs = 1000 / 60;

export const FRAME_METRIC_GROUP = "Frame";

export interface PerformanceMemory {
  usedJSHeapSize: number;
  jsHeapSizeLimit?: number;
}

export interface StatsPerformance {
  now(): number;
  memory?: PerformanceMemory;
}

export const FPS_METRIC: MetricDefinition = {
  id: "fps",
  label: "FPS",
  group: FRAME_METRIC_GROUP,
  view: "figure",
  min: 0,
  max: 100,
  better: "higher",
  aggregate: "last",
  palette: {
    ink: "var(--jolly-stats-fps, light-dark(#007c91, #00ffff))",
    bed: "var(--jolly-stats-fps-bed, light-dark(#d8f7fb, #001122))"
  }
};

export const MS_METRIC: MetricDefinition = {
  id: "ms",
  label: "Frame",
  group: FRAME_METRIC_GROUP,
  view: "chart",
  budget: kFrameBudgetMs,
  min: 0,
  max: 200,
  better: "lower",
  aggregate: "average",
  palette: {
    ink: "var(--jolly-stats-ms, light-dark(#16733a, #00ff66))",
    bed: "var(--jolly-stats-ms-bed, light-dark(#def6e6, #00220d))"
  },
  unit: "ms"
};

export const WORST_MS_METRIC: MetricDefinition = {
  id: "worstMs",
  label: "Worst",
  group: FRAME_METRIC_GROUP,
  view: "chart",
  budget: kFrameBudgetMs,
  min: 0,
  max: 200,
  better: "lower",
  aggregate: "max",
  palette: {
    ink: "var(--jolly-stats-worst, light-dark(#a65300, #ff9d00))",
    bed: "var(--jolly-stats-worst-bed, light-dark(#fff0d6, #221100))"
  },
  unit: "ms"
};

export function heapMetric(
  performanceSource: StatsPerformance
): MetricDefinition | null {
  const limit = performanceSource.memory?.jsHeapSizeLimit;
  if (performanceSource.memory === undefined) {
    return null;
  }

  return {
    id: "heap",
    label: "Heap",
    group: FRAME_METRIC_GROUP,
    view: "figure",
    min: 0,
    max: limit !== undefined && Number.isFinite(limit) && limit > 0 ? limit : undefined,
    better: "lower",
    aggregate: "last",
    palette: {
      ink: "var(--jolly-stats-heap, light-dark(#a6005a, #ff0088))",
      bed: "var(--jolly-stats-heap-bed, light-dark(#ffe0ef, #220011))"
    },
    unit: "bytes",
    sample: () => performanceSource.memory?.usedJSHeapSize ?? Number.NaN
  };
}
