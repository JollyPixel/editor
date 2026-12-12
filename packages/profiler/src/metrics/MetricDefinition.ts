// Import Third-party Dependencies
import {
  formatBytes,
  formatCount,
  formatDecimal,
  formatInteger,
  formatMilliseconds,
  formatPercent
} from "@jolly-pixel/utils";

// CONSTANTS
export const METRIC_AGGREGATIONS = ["last", "average", "max"] as const;
export const METRIC_DIRECTIONS = ["higher", "lower"] as const;
export const METRIC_VIEWS = ["chart", "figure", "trend", "value"] as const;
export const METRIC_UNITS = ["count", "integer", "decimal", "ms", "percent", "bytes"] as const;
const kUnitFormats: Record<MetricUnit, (value: number) => string> = {
  count: formatCount,
  integer: formatInteger,
  decimal: formatDecimal,
  ms: formatMilliseconds,
  percent: formatPercent,
  bytes: formatBytes
};

export type MetricAggregation = typeof METRIC_AGGREGATIONS[number];
export type MetricDirection = typeof METRIC_DIRECTIONS[number];
export type MetricView = typeof METRIC_VIEWS[number];
export type MetricUnit = typeof METRIC_UNITS[number];

export interface MetricPalette {
  ink?: string;
  bed?: string;
}

export interface MetricDefinition {
  id: string;
  label: string;
  /**
   * Takes precedence over `unit`.
   */
  format?: (value: number) => string;
  unit?: MetricUnit;
  /**
   * Folder a full readout files this metric under. Ungrouped metrics sit at
   * the root of the readout.
   */
  group?: string;
  /**
   * Omit for automatic scaling from the recorded history.
   */
  min?: number;
  max?: number;
  /**
   * Marked with a guide line when a full readout charts the metric.
   */
  budget?: number;
  /**
   * How a full readout shows the metric.
   * @default "trend"
   */
  view?: MetricView;
  /**
   * Drives the graph colour ramp.
   */
  better?: MetricDirection;
  aggregate?: MetricAggregation;
  palette?: MetricPalette;
  /**
   * Included in the one-at-a-time `jolly-stats` cycle. Set `false` for a
   * metric that only belongs in a full readout.
   * @default true
   */
  tile?: boolean;
  /**
   * Pulled once per refresh window from a live source.
   */
  sample?: () => number;
}

export type MetricDescription = Omit<MetricDefinition, "format" | "sample">;

export interface MetricSource {
  readonly metrics: readonly MetricDefinition[];
}

export interface MetricRange {
  min: number;
  max: number;
}

export function resolveMetricRange(
  definition: MetricDefinition,
  history: readonly number[]
): MetricRange {
  if (definition.min !== undefined && definition.max !== undefined) {
    return {
      min: definition.min,
      max: definition.max
    };
  }
  if (history.length === 0) {
    return {
      min: definition.min ?? 0,
      max: definition.max ?? 0
    };
  }

  let min = Infinity;
  let max = -Infinity;
  for (const value of history) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }

  return {
    min: definition.min ?? min,
    max: definition.max ?? max
  };
}

export function resolveMetricFormat(
  definition: MetricDefinition
): (value: number) => string {
  if (definition.format !== undefined) {
    return definition.format;
  }

  return definition.unit === undefined ?
    formatInteger :
    kUnitFormats[definition.unit];
}

export function describeMetric(
  definition: MetricDefinition
): MetricDescription {
  const { format, sample, ...description } = definition;
  if (description.palette !== undefined) {
    description.palette = { ...description.palette };
  }

  return description;
}
