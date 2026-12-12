# Metric definitions

`MetricDefinition` describes one `StatsRecorder` value and how a display such
as `jolly-stats` shows it. Everything below is exported from
`@jolly-pixel/profiler`.

```ts
interface MetricDefinition {
  id: string; // unique, non-empty
  label: string; // shown beside the value
  format?: (value: number) => string; // wins over unit, local only
  unit?: MetricUnit;
  group?: string; // column in a full readout, ignored by jolly-stats
  view?: MetricView; // how a full readout shows it, default "trend"
  budget?: number; // guide line on a chart
  min?: number; // fixed graph bound, else follows history
  max?: number;
  better?: "higher" | "lower"; // default ink: success, warning, else accent
  aggregate?: "last" | "average" | "max"; // recorder, default "last"
  palette?: MetricPalette;
  tile?: boolean; // false: left out of the jolly-stats cycle, default true
  sample?: () => number; // recorder, read just before each flush
}

interface MetricPalette {
  ink?: string; // readout and bars
  bed?: string; // background
}
```

- `aggregate` reduces the values pushed in one window: the last one, their
  mean, or the largest.
- Palette colours may use `var()`, `light-dark()` or `color-mix()`, resolved
  on the `jolly-stats` element. An invalid colour uses the default.
- The recorder stores a frozen copy, palette included. Display fields never
  clamp or reject recorded values.
- Prefer `unit` to `format`: `describeMetric` and captures drop `format`, so
  a metric formatted by a function reads as a bare number in Play and in a
  capture.

```ts
recorder.addMetric({
  id: "triangles",
  label: "TRIS",
  palette: {
    ink: "var(--app-tris, light-dark(#5b3cc4, #b69cff))",
    bed: "light-dark(#ece6ff, #1a1033)"
  }
});
```

## Views

A full readout such as `jolly-stats-board` lays out each group by view:

```ts
type MetricView = "chart" | "figure" | "trend" | "value";
```

- `chart`: a series of the group's shared chart, and a figure.
- `figure`: a large value under the chart, in the palette ink.
- `trend`: a row with a sparkline of the history.
- `value`: a row with the value alone, for counters that rarely move.

The chart shows a dashed guide at the largest `budget` of its series when the
history reaches it. The `chart` metrics of one group must format their values
the same way (same `format`, or same `unit`): `jolly-stats-board` throws a
`TypeError` otherwise.

`group` is the title a readout shows. The built-in metrics use
`FRAME_METRIC_GROUP` (`"Frame"`); give it to a metric to chart it with the
frame times:

```ts
import { FRAME_METRIC_GROUP } from "@jolly-pixel/profiler";

recorder.addMetric({
  id: "physicsMs",
  label: "Physics",
  unit: "ms",
  group: FRAME_METRIC_GROUP,
  view: "chart"
});
```

## Units

A `unit` lets a package describe a metric without importing a formatter. The
formatters below come from `@jolly-pixel/utils`.

```ts
type MetricUnit = "count" | "integer" | "decimal" | "ms" | "percent" | "bytes";
```

How `1234.5` reads:

- `count` (`formatCount`): `1,235`.
- `integer` (`formatInteger`): `1235`.
- `decimal` (`formatDecimal`): `1234.5`.
- `ms` (`formatMilliseconds`): `1234.5 ms`.
- `percent` (`formatPercent`): `1234.5 %`.
- `bytes` (`formatBytes`): `1.2 KiB`.

### `resolveMetricFormat(definition): (value: number) => string`

`format`, then the unit's formatter, then a whole number.

## `MetricSource`

```ts
interface MetricSource {
  readonly metrics: readonly MetricDefinition[];
}
```

Structural: a subsystem satisfies it by shape, without importing this package.
`@jolly-pixel/voxel.renderer` declares its own `VoxelMetric` and pins the
compatibility with a type test.

## Graph ranges

### `resolveMetricRange(definition, history: readonly number[]): MetricRange`

```ts
interface MetricRange {
  min: number;
  max: number;
}

resolveMetricRange({ id: "frameMs", label: "MS", min: 0 }, [12, 20, 16]);
// { min: 0, max: 20 }
```

A defined bound is kept. An omitted one takes the lowest or highest history
value, or `0` for an empty history.

## Groups

### `groupMetrics(definitions): readonly MetricGroup[]`

```ts
interface MetricGroup {
  title: string | null; // the shared `group`, null for ungrouped metrics
  metrics: readonly MetricDefinition[];
}
```

Groups keep the order of their first metric, and metrics keep their order
within a group.

## Sending a definition

### `describeMetric(definition): MetricDescription`

A copy of the definition without its functions, `format` and `sample`, so it
can cross `postMessage` or JSON. A display on the other side formats the
value from its `unit`.

```ts
type MetricDescription = Omit<MetricDefinition, "format" | "sample">;
```

`metricDescriptionSchema` is the `zod/mini` schema of a `MetricDescription`,
to parse one received from another page. `METRIC_UNITS`, `METRIC_VIEWS`,
`METRIC_DIRECTIONS` and `METRIC_AGGREGATIONS` list the values of `unit`,
`view`, `better` and `aggregate`.

## Exported types

`MetricDefinition`, `MetricDescription`, `MetricAggregation`,
`MetricDirection`, `MetricPalette`, `MetricGroup`, `MetricRange`,
`MetricSource`, `MetricUnit`, `MetricView`.
