# `jolly-stats-board`

`jolly-stats-board` shows every metric of a `StatsRecorder` from
`@jolly-pixel/profiler`, one column per metric `group`.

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
  recorder: StatsFeed | null; // property only, a StatsRecorder or any StatsFeed
  filter: ((definition: MetricDefinition) => boolean) | undefined; // property only
}
```

- `filter` keeps the metrics it returns `true` for, including metrics added
  later. Every metric shows without it, `tile: false` ones included.
- The element subscribes while connected and redraws once per recorder
  flush, skipping the flushes while it is not rendered (`checkVisibility()`).
  Charts and sparklines draw the recorder's `history`, so they show the same
  window after being hidden.

## Layout

- Each group is a column under its title; ungrouped metrics form a column
  without one. Columns are at least 160px wide and wrap.
- Within a column, each metric follows its `view` (see `MetricDefinition` in
  `@jolly-pixel/profiler`):
  - `chart` metrics share one chart, from 0 to a quarter above the highest
    value, with a dashed guide at the largest `budget` within that range.
    The chart ignores `min` and `max`. Its scale marks use the series' shared
    format; the board throws a `TypeError` when a group charts metrics
    formatted differently.
  - `chart` and `figure` metrics show their value large under it, as
    [`jolly-figure`](./figure.md) in their palette `ink`.
  - `trend` metrics are rows with a sparkline between `min` and `max`, or the
    history's own range.
  - `value` metrics are rows with the value alone.
- A column with a chart spans two columns once the board is 480px wide.
- Values use the definition's format.
