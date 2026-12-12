# Captures

A capture records the metrics of a `StatsRecorder` over time, for export or
comparison.

```ts
import {
  CaptureRecorder,
  StatsRecorder
} from "@jolly-pixel/profiler";

const stats = new StatsRecorder();
const captures = new CaptureRecorder(stats);

captures.start();
// ... frames run
const capture = captures.stop();
const trace = JSON.stringify(capture.toChromeTrace("My game"));
```

## `CaptureRecorder`

```ts
class CaptureRecorder {
  constructor(stats: StatsRecorder, options?: CaptureRecorderOptions);
  readonly recording: boolean;
  readonly elapsed: number; // ms since start(), 0 when idle
  readonly sampleCount: number; // samples so far, 0 when idle
  start(): void;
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
```

- A capture takes one sample each time the recorder flushes, every 250 ms by
  default. A sample holds the flushed value of every metric.
- `start()` does nothing while a capture records.
- `stop()` returns the capture and throws when none records.
- Metrics registered while recording are described in the capture. Samples
  taken before they existed leave them out.
- `dispose()` drops the current recording.

## `Capture`

```ts
class Capture {
  constructor(data: CaptureData);
  readonly startedAt: number; // milliseconds since 1970
  readonly metrics: readonly CaptureMetric[];
  readonly samples: readonly CaptureSample[];
  readonly duration: number; // time of the last sample, 0 when empty
  toJSON(): CaptureJSON;
  toChromeTrace(processName?: string): ChromeTrace;
}

interface CaptureMetric {
  readonly id: string;
  readonly label: string;
  readonly unit?: MetricUnit;
  readonly group?: string;
}

interface CaptureSample {
  readonly time: number; // milliseconds since the capture started
  readonly values: Readonly<Record<string, number>>; // by metric id
}
```

- The constructor copies and freezes its input. It throws when a sample time
  is not finite, negative, or earlier than the previous one.
- `toJSON()` returns `{ version: 1, startedAt, metrics, samples }`, with
  `startedAt` as an ISO string.

### Chrome trace

`toChromeTrace(processName = "JollyPixel")` returns a JSON trace that
Perfetto and the Chrome DevTools Performance panel open:

- one counter track per metric, named `<group> / <label>`, or `<label>`
  without a group;
- the counter value is keyed by the metric `unit`, or `value` without one;
- timestamps are in microseconds from the start of the capture.
