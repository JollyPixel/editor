# RuntimeCore

`RuntimeCore` drives a `RuntimeBackend` for one canvas: game loop, session,
overlay, loading screen, and metrics. It imports no renderer and no ECS: the
backend brings the world. `@jolly-pixel/backend.three` builds its three.js
`Runtime` on it.

```ts
import { RuntimeCore } from "@jolly-pixel/runtime";

const runtime = new RuntimeCore(canvas, backend, {
  renderOnDemand: true
});
await runtime.load({ scene: level });
```

How the parts fit together is in [ARCHITECTURE.md](../../ARCHITECTURE.md).

## new RuntimeCore(canvas, backend, options?)

```ts
interface RuntimeCoreOptions {
  /**
   * `true` refocuses the canvas after any click in the page. `"viewport"`
   * refocuses it when the pointer enters it, taking focus only from a
   * button, checkbox, radio, switch or tab outside a popover, dialog or open
   * popup, so keys pressed over the canvas no longer activate the last clicked
   * button. `false` never refocuses it.
   * @default true
   */
  focusCanvas?: boolean | "viewport";
  /**
   * Shows a hint while the canvas has no focus. Pair it with
   * `focusCanvas: false` or `"viewport"`, or the hint only flashes.
   * @default false
   */
  focusHint?: boolean | FocusHintOptions;
  /** Element or selector hosting `runtime.overlay`. @default tracks the canvas */
  overlay?: { container?: HTMLElement | string; };
  /**
   * Scheduler options of `runtime.loop` except `maxFps`, plus its `idleDelay`
   * (2000 by default).
   */
  loop?: Omit<FrameSchedulerOptions, "maxFps"> & { idleDelay?: number; };
  /** Render cap and governor, see FrameRate. @default FrameRate.adaptive() */
  frameRate?: FrameRate;
  /** Stops rendering while nothing changes. @default false */
  renderOnDemand?: boolean;
  /** Stops the loop while the canvas is off screen or inside a hidden frame. @default false */
  suspendWhenHidden?: boolean;
  /** Receives the startup steps. @default a logger that records nothing */
  logger?: RuntimeLogger;
  /** Starts `captures` counting from page load. @default false */
  bootCapture?: boolean;
}

interface FocusHintOptions {
  position?: OverlayPosition; // "top-center"
  inset?: number; // 12, pixels from the canvas edges
  text?: string; // "Click to focus"
}

interface RuntimeLogger {
  step<T>(
    name: string,
    run: () => Promise<T>,
    meta?: Record<string, unknown>
  ): Promise<T>;
}
```

Nothing runs until `load()` or `start()`.

## Properties

```ts
interface RuntimeCore<TWorld, TScene, TMetrics> {
  /** The backend's world, also assigned to `globalThis.game` for the devtools console. */
  readonly world: TWorld;
  /** Configure its scheduler before `start()` or `load()`. */
  readonly loop: GameLoop;
  /** Halves the render rate of an adaptive runtime; `null` otherwise. */
  readonly governor: FrameRateGovernor | null;
  /** Tells a throttled or overloaded machine from one keeping up; changes nothing. */
  readonly cadence: FrameCadence;
  readonly canvas: HTMLCanvasElement;
  /** HTML layer above the canvas. */
  readonly overlay: OverlayLayer;
  /** Times every frame, with or without a HUD. */
  readonly stats: StatsRecorder;
  /** Records captures of `stats`; span sources add to the one recording. */
  readonly captures: CaptureRecorder;
  /** Backend metrics, corner HUD and readout panel. */
  readonly metrics: RuntimeMetrics<TMetrics>;
  /** `true` between `start()` and `stop()`. */
  readonly running: boolean;
  readonly renderOnDemand: boolean;
}
```

See [`FrameRate`](./FrameRate.md), [`OverlayLayer`](./OverlayLayer.md) and
[`RuntimeMetrics`](./RuntimeMetrics.md).
The corner HUD and the readout panel mount through `runtime.metrics`.

## Frame breakdown

The runtime adds an `Event loop` group to `stats`:

- `frameGap` (`Between frames`): average time from the end of one frame to
  the start of the next, leaving out loop pauses.
- `inputDelay` (`Input delay`): longest wait before an input event was
  handled, per flush, from Event Timing entries of 16 ms or more. Only where
  the browser reports `event` entries.

While `captures` records, it also adds spans:

- `Long frame` spans on the `Long frames` track (`LONG_FRAME_TRACK`), from
  `long-animation-frame` entries, with `blocking` time in their args. Each
  script is a span within it, named after its invoker, with `invoker` type and
  `source` URL. Chromium only; elsewhere nothing.
- One span per User Timing measure on the `User Timing` track
  (`USER_TIMING_TRACK`), the `logger.step()` ones included. A capture
  started with `bootCapture` holds the steps run before the runtime existed.

## Methods

### load(options?): Promise\<void\>

Runs startup and calls `start()`. See [loading and startup](#loading-and-startup).

### start(): void

Attaches the focus listener and focus hint, calls the backend's `start()`,
and starts the loop. Idempotent.

### stop(): void

Reverses `start()`. Idempotent, and called when a world tick requests an exit.

### dispose(): void

Stops, then removes the HUD, readout panel, and overlay layer and disposes the
backend. Do not reuse the runtime.

### nextFrame(): Promise\<void\>

Requests a frame and resolves once a frame has rendered and emitted
`afterUpdate`. Never resolves while stopped.

### frames(count): Promise\<void\>

Awaits `nextFrame()` `count` times.

### compiledFrame(): Promise\<void\>

Awaits two frames, so that a scene `load()` just activated has awoken and
drawn. Then, while the backend reports `pendingCompiles`, it awaits
`compiled()` and another frame. Resolves once a frame has drawn every object.
Never resolves while stopped.

## Loading and startup

`load()` configures the device, loads startup assets and the initial scene
behind a loading screen, then calls `start()`. The step order is in
[ARCHITECTURE.md](../../ARCHITECTURE.md#startup).

With a loading screen, the runtime starts while the screen still covers the
canvas. The screen reads "Compiling shaders..." and stays up until
`compiledFrame()` resolves, so the first visible frame draws every object of
the scene. The wait lasts at most 3 s and is skipped while the page is hidden.
The scene's `awake()`, `start()` and first updates therefore run behind the
screen. Frames missed during that wait do not count toward halving the render
rate.

```ts
interface RuntimeCoreLoadOptions<TScene> {
  /** Initial scene, loaded through the backend before the runtime starts. */
  scene?: TScene;
  /** Extra asset references, loaded before the scene. */
  assets?: Iterable<AssetReference<unknown>>;
  /** Shows the canvas at once and ignores the two options below. @default false */
  skipLoadingScreen?: boolean;
  /** Minimum milliseconds the screen shows; assets load meanwhile. @default 850 */
  loadingDelay?: number;
  /** Parent of the loading screen. @default document.body */
  loadingContainer?: HTMLElement;
}
```

A failing step rejects with its `Error`, which the loading screen also
displays. The runtime stays stopped.

With the default `FrameRate.adaptive()`, frames rendered once `load()`
resolves feed `runtime.governor`, which halves the render rate while frames
keep missing their refresh. See [`FrameRate`](./FrameRate.md).

Whatever the frame rate, the same frames feed `runtime.cadence`, a
`FrameCadence` from `@jolly-pixel/loop`, with the time each frame took: the
CPU time of `world.tick()`, or the backend's `gpuTime` when it is larger.
Without `gpuTime`, a GPU-bound machine reads as `"throttled"`.

```ts
runtime.cadence.on("change", ({ state, refreshFps, displayFps }) => {
  console.info(`${state}: ${refreshFps.toFixed(0)} of ${displayFps.toFixed(0)} fps`);
});
```

## Rendering on demand

With `renderOnDemand: true`, the loop sleeps once no frame is owed and
`loop.idleDelay` milliseconds have passed since the last frame request. While
started, the runtime requests frames on:

- keyboard, pointer, wheel, and drag-and-drop events in the page;
- window `resize`, `focus`, and `blur`;
- a resize of the canvas container or a device pixel ratio change;
- a `gamepadconnected` event, or a held button or stick on a connected
  gamepad, sampled once per animation frame while idle without rendering;
- every frame after which `world.animating` or `world.input.wasActive` is
  `true`;
- every `invalidate` event of the world.

The HUD shows an `IDLE` badge while `loop.sleeping` is `true`. While awake, it
shows `THROTTLED` or `OVERLOADED` when `cadence.state` says so; hovering the
badge gives the frame rate against the display's. The runtime calls
`stats.skipGap()` whenever the loop starts or wakes, so the idle time never
shows up as an FPS drop.

## Startup tracing

`logger.step()` records the `assets` step of `load()`, and `scene` when a
scene is given. Once started, `load()` opens a `first frame` step with
`visibility` (`document.visibilityState`) that ends on the first rendered
frame. A `first frame` that never ends next to `visibility: "hidden"` explains
a scene that never woke. With a loading screen and a visible page, a `compile`
step follows and ends when `compiledFrame()` resolves, even after the screen
stopped waiting at 3 s.

## RuntimeBackend

```ts
interface RuntimeBackend<TWorld, TScene, TMetrics> {
  readonly world: TWorld;
  readonly frameSource: FrameSource;
  readonly metrics: TMetrics; // runtime.metrics.renderer
  readonly pendingCompiles: number;
  readonly gpuTime: number | null;

  adaptPixelRatio(ratio: number): void;
  loadScene(
    scene: TScene,
    onProgress: (progress: RuntimeSceneProgress) => void
  ): Promise<void>;
  compiled(): Promise<void>;
  start(): void;
  stop(): void;
  dispose(): void;
}
```

- `frameSource` drives `runtime.loop`.
- `metrics` is registered on `runtime.stats`.
- `load()` calls `adaptPixelRatio()` once with a ratio fit to the device: at
  most `2` on desktop and `1.5` on mobile. Ignore it when the user fixed the
  pixel ratio.
- `load()` awaits `loadScene()` for its `scene` option and shows the reported
  `completed`, `total`, and `currentAsset` on the loading screen.
- `pendingCompiles` counts the shader compiles in flight, and `compiled()`
  resolves once none is left. `compiledFrame()` reads both. A backend that
  compiles synchronously returns `0` and a resolved promise.
- `gpuTime` is the GPU time, in ms, of the latest frame the backend measured,
  or `null` when it does not measure it. It may lag a frame or two behind.
- `runtime.start()` calls `start()` before starting the loop, and
  `runtime.stop()` calls `stop()` before stopping it.
- `runtime.dispose()` calls `dispose()` last. The backend disposes its world.

## RuntimeWorld

```ts
interface RuntimeWorld {
  readonly animating: boolean;
  readonly input: {
    readonly wasActive: boolean;
    readonly keyboard: RuntimeKeyboard;
    readonly gamepad: GamepadPoller;
  };
  readonly assetCoordinator: AssetCoordinator;
  loop: GameLoop;

  tick(schedule: FrameSchedule): boolean;
  invalidate(): void;
  on(type: "invalidate", handler: () => void): unknown;
  once(type: "afterUpdate", handler: () => void): unknown;
}
```

- `loop` is set to `runtime.loop` when the runtime is created.
- `tick()` runs once per scheduled frame. Returning `true` stops the runtime.
- An `invalidate` event wakes a sleeping loop.
- `nextFrame()` resolves on the next `afterUpdate`.
- `animating` and `input.wasActive` keep an on-demand loop awake.
- `load()` loads its `assets` option through `assetCoordinator`.
- `input.keyboard` emits the `toggleKey` of the readout panel.

## Helpers for backends

A backend factory calls these before it builds its renderer.

### resolveRuntimeCanvas(target): HTMLCanvasElement

Returns `target` when it is a canvas, or the canvas a CSS selector matches.
Throws when the selector matches nothing, and a `TypeError` when the element
is not a canvas.

`target` is a `RuntimeCanvasTarget`: `HTMLCanvasElement | string`.

### resolveRuntimeAssetCatalog(input?): Promise\<AssetCatalog\>

Returns an `AssetCatalog` as is, an empty one when `input` is omitted, and
fetches and parses a string or `URL`. Rejects when the response is not ok.
