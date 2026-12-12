// Import Third-party Dependencies
import {
  resolveMetricFormat,
  type MetricDefinition,
  type MetricGroup
} from "@jolly-pixel/profiler";

// CONSTANTS
const kChartHeadroom = 1.25;

export interface BoardRow {
  metric: MetricDefinition;
  sparkline: boolean;
}

export interface BoardChart {
  series: readonly MetricDefinition[];
  format: (value: number) => string;
}

export interface BoardGroupLayout {
  title: string | null;
  chart: BoardChart | null;
  /**
   * Large values under the chart, charted metrics included.
   */
  figures: readonly MetricDefinition[];
  rows: readonly BoardRow[];
}

export interface ChartSeries {
  metric: MetricDefinition;
  history: readonly number[];
}

export interface ChartGuide {
  value: number;
  /**
   * Distance from the top of the chart, from 0 to 1.
   */
  offset: number;
}

export interface ChartScale {
  max: number;
  /**
   * At the largest budget of the series, `null` when above `max` or unset.
   */
  guide: ChartGuide | null;
}

export function layoutBoardGroup(
  group: MetricGroup
): BoardGroupLayout {
  const charted: MetricDefinition[] = [];
  const figures: MetricDefinition[] = [];
  const rows: BoardRow[] = [];
  for (const metric of group.metrics) {
    const view = metric.view ?? "trend";
    switch (view) {
      case "chart":
        charted.push(metric);
        figures.push(metric);
        break;
      case "figure":
        figures.push(metric);
        break;
      case "trend":
      case "value":
        rows.push({
          metric,
          sparkline: view === "trend"
        });
        break;
      default:
        view satisfies never;
    }
  }

  return {
    title: group.title,
    chart: boardChart(group.title, charted),
    figures,
    rows
  };
}

function boardChart(
  title: string | null,
  series: readonly MetricDefinition[]
): BoardChart | null {
  if (series.length === 0) {
    return null;
  }

  const [first] = series;
  const format = resolveMetricFormat(first);
  const mismatch = series.find((metric) => resolveMetricFormat(metric) !== format);
  if (mismatch !== undefined) {
    throw new TypeError(
      `Charted metric "${mismatch.id}" of group ${JSON.stringify(title)} ` +
      `does not format its values like "${first.id}"`
    );
  }

  return {
    series,
    format
  };
}

export function chartScale(
  series: Iterable<ChartSeries>
): ChartScale {
  let observed = 0;
  let budget = 0;
  for (const { metric, history } of series) {
    budget = Math.max(budget, metric.budget ?? 0);
    for (const value of history) {
      observed = Math.max(observed, value);
    }
  }
  const max = observed > 0 ? observed * kChartHeadroom : 1;

  return {
    max,
    guide: budget > 0 && budget <= max ?
      {
        value: budget,
        offset: (max - budget) / max
      } :
      null
  };
}

export function sparklinePoints(
  history: readonly number[],
  min: number,
  max: number,
  height: number
): string {
  const range = max - min || 1;
  const last = Math.max(history.length - 1, 1);
  const points: string[] = [];
  for (const [index, value] of history.entries()) {
    const t = Math.min(1, Math.max(0, (value - min) / range));
    points.push(`${round((index / last) * 100)},${round(height - (t * height))}`);
  }

  return points.join(" ");
}

function round(
  value: number
): number {
  return Math.round(value * 100) / 100;
}
