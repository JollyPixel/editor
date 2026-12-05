# Frame scheduling and performance

Runtime exposes its `GameLoop` as `runtime.loop`. The loop owns one
`FrameScheduler` and calls `world.tick(schedule)` once per rendered frame.

## Configure the loop

Pass initial scheduler options to `Runtime.create()` or configure the scheduler
before startup:

```ts
import { FrameRate, Runtime } from "@jolly-pixel/backend.three";

const runtime = await Runtime.create("canvas", {
  loop: {
    fixedFps: 60
  },
  frameRate: FrameRate.capped(144)
});
```

```ts
runtime.loop.scheduler.fixedFps = 60;
runtime.loop.timeScale = 0.5;
```

`fixedFps` controls the simulation rate. `frameRate` caps rendering
independently of that rate. Set `timeScale` to `0` to pause simulation time without stopping
the runtime. While paused, `runtime.loop.step()` advances the game by one fixed
step and draws it. Components read wall-clock time from
`world.time.unscaledDelta` when
they must keep moving in slow motion or while paused.

The [`GameLoop` reference](../../../loop/docs/gameloop.md) covers scheduling,
pause state, and frame-source behavior.

A tool or editor whose view only changes on input or data can stop rendering
in between with `renderOnDemand: true`. See
[rendering on demand](../runtime/Runtime.md#rendering-on-demand) for what wakes it
and how a component asks for frames.

## Choose a frame rate

`frameRate` takes one of three modes:

- `FrameRate.adaptive()`, the default: renders at the display rate. Once
  `runtime.load()` resolves, `runtime.governor` halves that rate while frames
  keep missing their refresh, and tries the full rate again a few seconds
  later.
- `FrameRate.display()`: renders at the display rate and never halves. Use it
  for benchmarks and demos.
- `FrameRate.capped(maxFps)`: renders at most `maxFps` frames per second and
  never halves.

Listen to the governor to learn when it changes the rate:

```ts
runtime.governor?.on("change", ({ halved, maxFps }) => {
  console.info(`rendering at ${maxFps} fps, halved: ${halved}`);
});
```

## Control startup device settings

`runtime.load()` caps the pixel ratio at 2, or 1.5 on mobile. That cap
is skipped when `Runtime.create()` received
`renderer.output.pixelRatio` or `renderer.output.maxPixelRatio`.

## Show performance statistics

The runtime always records. `runtime.stats` is a `StatsRecorder` the loop
brackets around every frame, and the recorder is where metrics are
registered. `includePerformanceStats` only decides what is displayed.

Set it to `true` to mount the default HUD in the top-left corner of the
canvas:

```ts
const runtime = await Runtime.create("canvas", {
  includePerformanceStats: true
});
```

Choose another anchor with `position` and the edge distance with `inset`:

```ts
const runtime = await Runtime.create("canvas", {
  includePerformanceStats: {
    position: "top-right",
    inset: 12
  }
});
```

The HUD is mounted through `runtime.overlay`, so it follows the canvas when the
canvas moves or resizes. See `OverlayLayer` to mount it
inside a container element instead. The HUD is removed by `runtime.dispose()`.

Pass `mount: false` when application code will display or consume the recorder:

```ts
const runtime = await Runtime.create("canvas", {
  includePerformanceStats: {
    mount: false
  }
});

const recorder = runtime.stats;
```

See the [`StatsRecorder` reference](../../../ui/docs/api/stats/stats-recorder.md)
for the recorder API.

## Record what a subsystem counts

The HUD cycles one metric at a time. Anything a subsystem counts joins it
through `runtime.stats`, as a source describing its own metrics:

```ts
const release = runtime.stats.addSource(engine.inspector);
```

Hold `release` whenever the subsystem is torn down before the runtime is,
because a metric left behind keeps sampling it.

A source is anything carrying a `metrics` array of
[metric definitions](../../../ui/docs/api/stats/metric-definition.md). Each
definition names its own `label`, the `unit` a display formats it with, and the
`group` a readout files it under, so nothing downstream repeats them.

The renderer's own counters are registered by the runtime, under the
`renderer` group.

## Read renderer counters outside a draw

Three.js resets `renderer.info.render` at the start of every animation-loop
tick, including ticks the frame cap skips. A draw-call counter read from its
own `requestAnimationFrame` loop therefore flickers between zero and the real
count. Read the counters the runtime latched on the last `draw` instead:

```ts
const { drawCalls, triangles } = runtime.metrics.renderer.frame;
```

See [renderer counters](../runtime/RendererMetrics.md).

## Show a full readout

A HUD showing one metric at a time is not a readout. Add a panel listing every
registered metric, grouped as the definitions describe:

```ts
const runtime = await Runtime.create("canvas", {
  includePerformanceStats: {
    panel: {
      title: "Performance [F3]",
      toggleKey: "F3",
      hidden: true
    }
  }
});
```

The panel floats by default. To put it in a dock, or to merge it into a pane
the application already owns, mount it once the pane exists and give it a
target:

```ts
const panel = await runtime.metrics.mountPanel({
  target: inspectorPane,
  toggleKey: "F3"
});
```

An `HTMLElement` target receives a pane of its own; a facade container takes
the folders directly. Metrics registered after the panel is mounted join it on
their own, so the order between mounting and `addSource()` does not matter.

A readout that should stay a window, yet be dockable, targets the
`jolly-dock-layout` with `floating`:

```ts
const panel = await runtime.metrics.mountPanel({
  target: document.querySelector("jolly-dock-layout"),
  floating: true,
  key: "performance",
  toggleKey: "F3",
  hidden: true
});
```

The layout then owns the window, so it can be dragged into any of its docks or
merged into a pane group as a tab. Without a layout target the pane floats
under `document.body`, where no layout can accept it.

Add controls of your own beside the rows through `panel.container`:

```ts
panel.container
  .addFolder({ title: "inspector" })
  .addBinding(inspector, "chunkBounds", { label: "chunk bounds" });
```

A metric belonging in the readout but not in the corner HUD sets `tile: false`
on its definition, which keeps the HUD cycle short.
