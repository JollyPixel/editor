# `jolly-stats-board`

`jolly-stats-board` graphs every metric of a `StatsRecorder` from
`@jolly-pixel/profiler`, one [`jolly-graph`](../monitors/graph.md) per metric.

```ts
import "@jolly-pixel/ui/elements/stats-board";
import { StatsRecorder } from "@jolly-pixel/profiler";

const recorder = new StatsRecorder();
const board = document.createElement("jolly-stats-board");
board.recorder = recorder;
document.body.append(board);
```

## Properties

```ts
interface StatsBoardElement {
  recorder: StatsRecorder | null; // property only
  filter: ((definition: MetricDefinition) => boolean) | undefined; // property only
}
```

- Metrics are grouped by their `group`, under a heading. Metrics without
  one have no heading, first when the built-in metrics are registered first.
- `filter` keeps the metrics it returns `true` for, including metrics added
  later. Every metric shows without it, `tile: false` ones included.
- `min`, `max` and the format of each definition apply to its graph.
- The element subscribes while connected and redraws once per recorder
  flush, skipping the flushes while it is not rendered (`checkVisibility()`).
  Each graph draws the recorder's `history` of its metric, so it shows the
  same window after being hidden, and advances even when a value repeats.
- Graphs fill columns at least 140px wide.
