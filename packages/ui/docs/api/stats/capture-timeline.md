# `jolly-capture-timeline`

`jolly-capture-timeline` shows the frames of a `Capture` from
`@jolly-pixel/profiler` as a strip of bars, and the spans of the selected
frame on one lane per track.

```ts
import "@jolly-pixel/ui/elements/capture-timeline";

const timeline = document.createElement("jolly-capture-timeline");
timeline.capture = runtime.captures.stop();
document.body.append(timeline);
```

## Properties

```ts
interface CaptureTimelineElement {
  capture: Capture | null; // property only
  budget: number; // "budget", ms, default 1000 / 60
  readonly selected: number; // index of the selected frame, -1 without one
  readonly frames: readonly StatsFrame[]; // the capture's frames, in time order
}
```

## Methods

### `select(index: number): void`

Selects a frame, clamped to the frames there are. Does nothing without
frames.

## Behaviour

- A new `capture` selects its slowest frame.
- The strip draws one bar per frame, scaled to the slowest frame or the
  budget, with a dashed line at the budget. Frames over budget use the
  warning colour; the selected one the accent.
- Click a bar to select its frame. With the strip focused, Left, Right, Home
  and End move the selection.
- Each span track gets a lane listing the spans that overlap the selected
  frame, clipped to it. A span that lies within another of its track sits
  one row below it. A span's title gives its duration and args; numeric args read as
  milliseconds.
- Without a capture or without frames, a line says so.

## Parts

- `header`, `strip`, `lane`, `box`, `empty`.
