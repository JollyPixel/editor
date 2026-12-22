# Monitors

Read-only values. They do not poll: assign each new value.

## `jolly-monitor`

```html
<jolly-monitor label="Draw calls"></jolly-monitor>
```

```ts
interface MonitorElement {
  label: string;
  value: number | string;
  format: ((value: number) => string) | undefined; // numbers only
}
```

## `jolly-graph`

A sparkline of recent values.

```ts
const graph = document.querySelector("jolly-graph");
graph.label = "Frame time";
graph.value = 16.7; // adds a sample
```

```ts
interface GraphElement {
  label: string;
  value: number;
  min: number | undefined; // default: follows the samples
  max: number | undefined;
  rows: number; // height in rows, default 3
  samples: number; // samples kept, default 60
  format: ((value: number) => string) | undefined;
  // Property only: draws these values instead, oldest first.
  history: readonly number[] | undefined;
}
```

Assign a new `history` array to redraw.

## Formatters

- `formatInteger`, `formatCount`, `formatDecimal`, `formatMilliseconds`,
  `formatPercent`
- `formatVector(value, precision?)`: comma-joined axes, two decimals by
  default.
