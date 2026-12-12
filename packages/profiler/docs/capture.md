# Captures

A capture records the metrics, frames and spans of a stats feed over time,
for export, summaries or an A/B comparison.

```ts
import {
  CaptureRecorder,
  StatsRecorder,
  compareCaptures
} from "@jolly-pixel/profiler";

const stats = new StatsRecorder();
const captures = new CaptureRecorder(stats);

captures.start();
// ... frames run
const before = captures.stop();
// ... change one thing, then capture the same frames again
captures.start();
const after = captures.stop();

const { frames } = compareCaptures(before, after);
const trace = JSON.stringify(after.toChromeTrace("My game"));
```

## `CaptureRecorder`

```ts
class CaptureRecorder {
  constructor(stats: StatsFeed, options?: CaptureRecorderOptions);
  readonly recording: boolean;
  readonly elapsed: number; // ms since the origin, 0 when idle
  readonly sampleCount: number; // samples so far, 0 when idle
  start(options?: CaptureStartOptions): void;
  record(during: () => Promise<void>, options?: CaptureRecordOptions): Promise<Capture>;
  span(span: CaptureSpanData): void;
  subscribe(listener: (recording: boolean) => void): () => void;
  subscribeSpans(listener: (span: CaptureSpanData) => void): () => void;
  whileRecording(acquire: () => () => void): () => void;
  stop(): Capture;
  dispose(): void;
}

interface CaptureRecorderOptions {
  /** @default performance.now() and Date.now() */
  clock?: CaptureClock;
}

interface CaptureClock {
  now(): number; // milliseconds, monotonic
  epoch(): number; // milliseconds since 1970
}

interface CaptureStartOptions {
  origin?: number; // clock time the capture counts from, default clock.now()
}

interface CaptureRecordOptions {
  signal?: AbortSignal;
}
```

- A capture takes one sample each time the feed flushes, every 250 ms by
  default. A sample holds the flushed value of every metric.
- The capture keeps every frame the feed reports.
- `start()` does nothing while a capture records. `start({ origin: 0 })`
  counts from page load, so spans measured during boot fit in.
- Metrics registered while recording are described in the capture. Samples
  taken before they existed leave them out.
- `stop()` returns the capture and throws when none records.
- `dispose()` drops the current recording.
- `subscribe()` listeners hear `true` when a recording starts and `false`
  when it stops or is dropped.

### `record(during, options?): Promise<Capture>`

Records while the promise `during()` returns runs, then answers the capture,
such as `captures.record(() => runtime.frames(60))`. Throws at once while a
capture records. Drops its recording and rejects when `during()` rejects,
when `signal` aborts (with its reason) or when something else stops the
recording.

### `span(span): void`

Adds a span with its `start` in clock time. Adds nothing when no capture
records or when the span starts before the origin.

### `subscribeSpans(listener): () => void`

Calls `listener` with each span a recording keeps, as given to `span()`, its
`start` still in clock time. A process that records spans for another one
forwards them with it.

### `whileRecording(acquire): () => void`

Calls `acquire` when a recording starts, at once if one already records, and
the function it returns when that recording stops or is dropped. Span
sources use it to observe only while recording. The returned function stops
following recordings and releases what is held.

## `Capture`

```ts
class Capture {
  constructor(data: CaptureData);
  readonly startedAt: number; // milliseconds since 1970
  readonly metrics: readonly CaptureMetric[];
  readonly samples: readonly CaptureSample[];
  readonly frames: readonly StatsFrame[]; // in time order
  readonly spans: readonly CaptureSpan[];
  readonly duration: number; // end of the last sample, frame or span, 0 when empty
  metricValues(id: string): number[]; // the samples' values of one metric
  frameDurations(): number[];
  summary(): CaptureSummary;
  slowestSpans(count: number, track?: string): CaptureSpan[];
  toJSON(): CaptureJSON;
  toChromeTrace(processName?: string): ChromeTrace;
}

interface CaptureData {
  startedAt: number;
  metrics: readonly CaptureMetric[];
  samples: readonly CaptureSample[];
  frames: readonly StatsFrame[];
  spans: readonly CaptureSpanData[];
}

type CaptureMetric = Readonly<Pick<MetricDefinition, "id" | "label" | "unit" | "group" | "better">>;

interface CaptureSample {
  readonly time: number; // milliseconds since the capture started
  readonly values: Readonly<Record<string, number>>; // by metric id
}

interface StatsFrame {
  readonly start: number; // milliseconds since the capture started
  readonly duration: number; // milliseconds
}

interface CaptureSpan {
  readonly name: string;
  readonly track: string; // DEFAULT_SPAN_TRACK, "Main", when the input has none
  readonly start: number; // milliseconds since the capture started
  readonly duration: number; // milliseconds
  readonly args?: Readonly<Record<string, number | string>>;
}
```

- The constructor copies and freezes its input. It throws when a sample time
  is not finite, negative, or earlier than the previous one, and when a frame
  or span starts before 0 or has no finite duration. It sorts frames by start.
- A metric keeps `id`, `label`, `unit`, `group` and `better` only, so a
  `MetricDefinition` passes as is. Those five keys are always present, set to
  `undefined` when the input has none; a span's `args` too.
- Spans do not name a parent: a span that lies within another of its track
  nests under it, as in a Chrome trace.
- `slowestSpans(count)` sorts spans by duration; give a `track` to look at
  that track only.
- `toJSON()` returns `{ version: 1, startedAt, metrics, samples, frames, spans }`,
  with `startedAt` as an ISO string. The arrays are the capture's own frozen
  ones.

### `parseCapture(value: unknown): Capture`

Reads a parsed capture JSON of version 1. Throws an `Error` naming the path
of every field that is missing or has the wrong type, including an unknown
`version`.

## Summaries

```ts
interface CaptureSummary {
  readonly duration: number;
  readonly frames: MetricSummary | null; // from the frame durations
  readonly metrics: Readonly<Record<string, MetricSummary>>; // by metric id
}

interface MetricSummary {
  readonly mean: number;
  readonly p95: number;
  readonly worst: number;
  readonly count: number;
}
```

- A metric summarizes its samples, one per flush; `frames` summarizes every
  frame.
- `p95` and `worst` look toward the metric's worse direction: the highest
  values by default, the lowest when `better` is `"higher"`.
- Metrics without samples are left out; `frames` is `null` without frames.

## Comparison

### `compareCaptures(base: Capture, candidate: Capture): CaptureComparison`

```ts
interface CaptureComparison {
  readonly frames: MetricChange | null; // id "frame", unit "ms"
  readonly metrics: readonly MetricChange[]; // metrics both captures sampled
}

interface MetricChange {
  readonly id: string;
  readonly label: string;
  readonly unit?: MetricUnit;
  readonly better: "higher" | "lower";
  readonly base: MetricSummary;
  readonly candidate: MetricSummary;
  readonly meanChange: number; // candidate - base
  readonly p95Change: number; // candidate - base
  readonly withinNoise: boolean;
}
```

A change is within noise when either side has fewer than 5 values, when the
means differ by 2% or less, or when a Mann-Whitney U test gives p ≥ 0.05.

### Chrome trace

`toChromeTrace(processName = "JollyPixel")` returns a JSON trace that
Perfetto and the Chrome DevTools Performance panel open:

- one counter track per metric on a `Metrics` thread, named
  `<group> / <label>`, or `<label>` without a group;
- the counter value is keyed by the metric `unit`, or `value` without one;
- the frames as `Frame` complete events on a `Frames` thread;
- one thread per span track, each span a complete event with its `args`;
- timestamps are in microseconds from the start of the capture.
