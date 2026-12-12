# RuntimeMetrics

`runtime.metrics` holds the backend's metric source and mounts the two
displays of `runtime.stats`: the corner HUD and the profiler. Register your
own metrics on `runtime.stats`, a `StatsRecorder` from
`@jolly-pixel/profiler`.

```ts
const release = runtime.stats.addSource(engine.inspector);
await runtime.metrics.mount({ profiler: { toggleKey: "F3" } });
```

## Properties

```ts
interface RuntimeMetrics<TMetrics> {
  /** The backend's `metrics` source, registered on `runtime.stats`. */
  readonly renderer: TMetrics;
  /** The mounted corner HUD, or `null`. */
  readonly hud: PerformanceStatsHud | null;
  /** The mounted profiler or profiler drawer, or `null`. */
  readonly profiler: Profiler | null;
}
```

## Methods

### mount(option?): Promise\<void\>

Mounts what `option` asks for, the HUD and the profiler drawer in parallel. With
`mount: false` the HUD already mounted stays as it is.

```ts
type PerformanceStatsOption = true | {
  mount?: boolean; // true, mounts the HUD
  position?: OverlayPosition; // "top-left"
  inset?: number; // 8, pixels from the canvas edges
  profiler?: boolean | ProfilerDrawerOptions; // false, mounts the drawer
};
```

### mountHud(placement?): Promise\<PerformanceStatsHud\>

Mounts the corner HUD on `runtime.overlay` and disposes the previous one.
`placement` takes the `position` and `inset` above.

### mountProfiler(options): Promise\<Profiler\>

Mounts the [profiler](#profiler) in `options.target` and disposes the previous
profiler or drawer.

### mountProfilerDrawer(options?): Promise\<ProfilerDrawer\>

Mounts the [profiler drawer](#profilerdrawer) and disposes the previous
profiler or drawer.

### dispose(): void

Removes the HUD and the profiler. Called by `runtime.dispose()`.

## PerformanceStatsHud

The HUD cycles the tile metrics of `runtime.stats` and shows an `IDLE` badge
while the loop sleeps. Set `hidden` to hide it without unmounting it.

## Profiler

The profiler shows every metric of `runtime.stats` in a
`jolly-stats-board`, one column per metric `group`, and records them.
Metrics registered later join it on their own.

```ts
interface Profiler {
  /** The readout. */
  readonly element: StatsBoardElement;
  /** Whether a capture is being recorded. */
  readonly recording: boolean;
  /** Starts a capture. Does nothing while one records. */
  record(): void;
  /** Ends the capture and returns it. Throws when none records. */
  stop(): Capture;
  /** Removes the readout, the Record action and its status. */
  dispose(): void;
}
```

The Record action calls `record()`, then `stop()` on the next click and hands
the capture to `onCapture`. While recording, a status beside it shows the
elapsed time and the samples taken (`0:07 · 28 samples`). It records on
`runtime.captures`: it follows recordings started elsewhere, and `dispose()`
leaves a recording running. A `Capture` holds one sample per recorder flush,
every frame and the spans of its sources; see `@jolly-pixel/profiler`. The target's owner
shows and hides it; the readout only redraws while it is rendered.

### ProfilerOptions

```ts
interface ProfilerOptions {
  /** A `jolly-pane` receiving the readout. */
  target: HTMLElement;
  /**
   * Receives the Record action and its status in its `actions` slot, such
   * as the `jolly-pane-group` holding `target`.
   * @default target
   */
  actions?: HTMLElement;
  /** Keeps only the metrics it accepts, later ones included. */
  filter?: (metric: MetricDefinition) => boolean;
  /**
   * Receives each stopped capture.
   * @default downloads `profile-<start>.json`, a Chrome trace
   */
  onCapture?: (capture: Capture) => void;
  /** Called when a recording starts or stops. */
  onRecordingChange?: (recording: boolean) => void;
  /**
   * Unmounts the profiler and clears `profiler`. Aborted before
   * `mountProfiler()` resolves, the mount is dropped and the current
   * profiler stays.
   */
  signal?: AbortSignal;
}
```

## ProfilerDrawer

A `Profiler` in a bottom `jolly-dock` of its own, fixed over the page, for a
game with no editor around it.

```ts
interface ProfilerDrawer extends Profiler {
  /** Shows or hides the dock. */
  hidden: boolean;
  /** Also removes the dock and stops listening to `toggleKey`. */
  dispose(): void;
}

interface ProfilerDrawerOptions extends Omit<ProfilerOptions, "target" | "actions"> {
  /** Heading of the dock. @default "Profiler" */
  title?: string;
  /** Namespace the dock persists its size under. */
  storageKey?: string;
  /** `KeyboardEvent.code` toggling `hidden`, read from the world keyboard. */
  toggleKey?: string;
  /** Starts hidden. @default false */
  hidden?: boolean;
}
```

