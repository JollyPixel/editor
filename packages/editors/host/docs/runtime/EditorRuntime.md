# EditorRuntime

Boots a `Runtime` from `@jolly-pixel/runtime` for an editor's 3D view, with the
keyboard rules an editor needs next to UI panels. An editor creates it in its
definition's `createRuntime`.

```ts
static createRuntime(logger: HostLogger): Promise<EditorRuntime> {
  return EditorRuntime.create("#canvas", { logger });
}

// in mount()
await context.runtime.load(scene);
```

## Properties

```ts
readonly runtime: Runtime;
readonly energySaving: EnergySaving;
readonly profiler: ProfilerDock;
get samples(): number | undefined;
```

`samples` is the `?samples=` [query parameter](../launch/QueryParams.md#host-parameters),
for an editor that builds its own multisampled render targets.

## Energy saving

`energySaving` caps the view at 30 fps to draw less power. The host makes it
follow the `energySaving` field of `RUNTIME_PREFERENCES`, shown as Energy
saving in the studio's Viewport settings.

```ts
type EnergySavingMode = "off" | "battery" | "always";

class EnergySaving {
  constructor(cap: { maxFps: number }, power?: BatteryPower);

  mode: EnergySavingMode; // "off"
  readonly active: boolean;

  follow(preferences: Preferences): void;
  dispose(): void;
}

class BatteryPower {
  constructor(request?: (() => Promise<BatteryStatus>) | null);

  readonly discharging: boolean;

  watch(listener: () => void): () => void;
  dispose(): void;
}
```

- `"off"` leaves the cap the runtime started with. `"always"` lowers it to
  30 fps, or keeps it when already lower, such as `?max-fps=24`. Going back to
  `"off"` restores it.
- `"battery"` caps only while `BatteryPower.discharging` is `true`, and
  follows the battery as it is plugged or unplugged.
- `BatteryPower` reads `navigator.getBattery()` on its first `watch()`. Only
  Chromium browsers and the desktop app have it; elsewhere, or when the page
  may not use it, `discharging` stays `false` and `"battery"` never caps.
- `EnergySaving` writes `maxFps` only when the cap changes, and nothing else
  should write it meanwhile.
- `EditorRuntime.dispose()` disposes it, which restores the cap.

## Profiler

A 3D editor declares a bottom `jolly-dock[key="profiler"]`, hidden, whose
`jolly-pane-group` holds a `jolly-pane[key="frame"]`, optionally
`jolly-pane[key="passes"]` and `jolly-pane[key="capture"]`, and any panes of
its own, then attaches `editorRuntime.profiler` to the page.

```html
<jolly-dock key="profiler" side="bottom" collapsible size="220" hidden>
  <jolly-pane-group active="frame">
    <jolly-pane key="frame" heading="Frame" icon="profiler" locked></jolly-pane>
    <jolly-pane key="passes" heading="Passes" icon="profiler-passes" tone="sky" locked></jolly-pane>
    <jolly-pane key="capture" heading="Capture" icon="profiler-timeline" tone="sky" locked></jolly-pane>
    <jolly-pane key="draws" heading="Draws" locked>...</jolly-pane>
  </jolly-pane-group>
</jolly-dock>
```

```ts
teardown.defer(editorRuntime.profiler.attach({
  logger: context.logger
}));
```

```ts
class ProfilerDock {
  readonly state: ProfilerDockState;
  hidden: boolean; // what the user asked for, true until shown
  readonly blockedBy: string | null; // why the dock cannot show
  readonly recording: boolean; // the mounted profiler records a capture
  block(reason: string | null): void;
  toggle(): void;
  attach(options: ProfilerDockAttachOptions): () => void;
  on(type: "change", listener: () => void): void;
  off(type: "change", listener: () => void): void;
}

type ProfilerDockState = "detached" | "blocked" | "hidden" | "shown";

interface ProfilerDockAttachOptions {
  logger: Systems.Logger;
  root?: ParentNode; // where to find the dock, default document
}
```

- `attach()` finds the page's `jolly-dock[key="profiler"]`, its frame pane and
  the `jolly-pane-group` holding it, and returns the function that detaches
  them. It throws when any of them is missing.
- `state` is `"detached"` until attached, then `"blocked"` while something
  blocks the dock, else `"hidden"` or `"shown"` as `hidden` says.

- The `profiler` field of `RUNTIME_PREFERENCES` drives `hidden`, before
  and after `attach()`. `toggle()`, used by the toolbar button and
  `Mod+Shift+P`, and the `runtime.profiler` console variable change that
  field. `toggle()` does nothing while detached or blocked.
- The runtime profiler mounts into the frame pane the first time the dock
  shows, and again on the next show if that mount failed: a readout of every
  `runtime.stats` metric, and a Record action on `runtime.captures`. The
  Record action sits at the end of the pane group's tab strip, so it stays
  in reach on every tab.
- The passes pane lists `runtime.passes.timings()`, refreshed on each stats
  flush. The pass inspector only runs while that list is on screen or a
  capture records. Without `?gpu-time`, it says GPU times are missing.
- The capture pane shows each stopped capture in a `jolly-capture-timeline`
  and becomes the active tab; an Export action beside Record downloads it as
  a Chrome trace. Without a capture pane, Stop downloads the trace at once.
  See `runtime.metrics.mountProfiler()` in
  `@jolly-pixel/runtime`.
- `block(reason)` hides the dock and disables the toggle, with `reason` as
  its title, such as an editor that needs the bottom edge for another dock.
  `block(null)` lifts it.
- `change` fires when `hidden`, the block, the attachment or `recording`
  changes.
- The readout only redraws while the frame pane is shown.

## Methods

### static create(canvas, options?): Promise<EditorRuntime>

Takes the arguments of `Runtime.create`.

- When a shell holds the page, in a studio tab or in a window the studio
  opened, the view renders on demand: after input, `world.invalidate()`, and
  while a `world.keepAlive()` predicate holds. A component that changes the
  scene from room traffic must invalidate the world itself.
- A standalone page renders continuously, so the performance overlay reports
  a real frame rate. `?render=continuous` or `?render=on-demand` overrides
  both.
- A hidden studio tab stops rendering until its canvas shows again.
- Open dialogs and popovers keep their keys: the runtime keyboard ignores them
  until the layer closes.
- `focusCanvas` defaults to `"viewport"`: when the pointer enters the canvas, it
  takes focus back from a clicked button, so Space or Enter pressed over the
  view does not press that button again. Fields, lists and open popups keep
  their focus.
- The view renders at `FrameRate.display()`, so the rate never halves. A
  `frameRate` option replaces it, and `?max-fps=` replaces both.

### load(scene): Promise<void>

Loads the scene without a loading screen.

- `load` resolves before the scene awakes, so a scene with async setup needs
  its own readiness promise.
- After a switch the runtime is already running: `load` replaces the scene
  and keeps the frame-rate cap.

### follow(preferences): void

Makes the widgets and `energySaving` follow `RUNTIME_PREFERENCES`. The host
calls it on every mount for a runtime made by `createRuntime`.

### applyOptions(options): void

Replaces the project's runtime options on the world and draws a frame.

### capture(request) and snapshot(request)

Answer the shell's [profile captures](../shell/Shell.md#profile-captures) and
[snapshots](../shell/Shell.md#snapshots). Both reject while the view is off
screen or when it stops rendering before `timeoutMs`.

### suspendKeyboardOnHover(target, event): () => void

Suspends the runtime keyboard while the pointer is over a panel that has its
own shortcuts. `event` is a `CustomEvent` whose `detail` is
`{ hovering: boolean }`, such as the pixel-draw panel's `canvas-hover-change`.

```ts
const resume = editorRuntime.suspendKeyboardOnHover(
  texturePanel,
  "canvas-hover-change"
);
```

The returned function removes the listener and lifts the suspension, even
during a hover. Held keys are released when the suspension starts.
