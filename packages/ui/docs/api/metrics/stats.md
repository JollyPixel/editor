# Stats

Elements over the recorder and captures of `@jolly-pixel/profiler`.

## `jolly-stats`

One metric and its graph. Clicking it shows the next metric.

```ts
import "@jolly-pixel/ui/elements/stats";
import { StatsRecorder } from "@jolly-pixel/profiler";

const stats = document.createElement("jolly-stats");
stats.recorder = new StatsRecorder();
document.body.append(stats);
```

```ts
interface StatsElement {
  recorder: StatsFeed | null; // property only
  // Stores the shown metric, "" stores nothing.
  storageKey: string; // attribute storage-key, default "jolly-stats"
  storage: StorageAdapter; // property only
}
```

- `--jolly-stats-fps`, `--jolly-stats-ms`, `--jolly-stats-worst`,
  `--jolly-stats-heap`, and the same names ending in `-bed`.

## `jolly-stats-board`

Every metric of a recorder, one column per metric `group`.

```ts
interface StatsBoardElement {
  recorder: StatsFeed | null; // property only
  // Property only: which metrics to show.
  filter: ((definition: MetricDefinition) => boolean) | undefined;
}
```

- The `view` of a metric picks a chart, a figure, a sparkline or a plain value.
- Metrics charted in one group must share a format, or the board throws a
  `TypeError`.

## `jolly-figure`

One large value under its label.

```html
<jolly-figure label="Draw calls" value="128"></jolly-figure>
```

```ts
interface FigureElement {
  label: string;
  value: string; // already formatted
  hint: string; // tooltip, adds an information icon
}
```

- Parts: `label`, `value`.
- `--jolly-figure-ink`, `--jolly-figure-size`

## `jolly-timing-table`

CPU and GPU times, such as render passes.

```ts
const table = document.createElement("jolly-timing-table");
table.rows = [
  { name: "Scene", cpu: 2.1, gpu: 3.4 },
  { name: "Output", cpu: 0.2, gpu: null }
];
```

```ts
interface TimingTableElement {
  rows: readonly TimingRow[]; // property only
  note: string; // shown under the table
  empty: string; // shown without rows
}

interface TimingRow {
  readonly name: string;
  readonly cpu: number; // ms
  readonly gpu: number | null; // ms
}
```

- Parts: `table`, `note`, `empty`.

## `jolly-capture-timeline`

The frames of a `Capture`, and the spans of the selected one.

```ts
const timeline = document.createElement("jolly-capture-timeline");
timeline.capture = runtime.captures.stop();
```

```ts
interface CaptureTimelineElement {
  capture: Capture | null; // property only
  budget: number; // ms, default 1000 / 60
  readonly selected: number; // frame index, -1 without one
  readonly frames: readonly StatsFrame[];

  select(index: number): void;
}
```

- A new capture selects its slowest frame.
- Parts: `header`, `strip`, `lane`, `box`, `empty`.

## `downloadCaptureTrace`

Downloads a capture as a trace for Chrome DevTools or Perfetto.

```ts
import { downloadCaptureTrace } from "@jolly-pixel/ui";

downloadCaptureTrace(capture, {
  processName: "My game", // default "JollyPixel"
  filePrefix: "game-profile" // default "profile"
});
```
