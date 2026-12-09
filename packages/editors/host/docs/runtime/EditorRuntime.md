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
get samples(): number | undefined;
```

`samples` is the `?samples=` [query parameter](../params/QueryParams.md#host-parameters),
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
- The view renders at `FrameRate.display()`, so the rate never halves. A
  `frameRate` option replaces it, and `?max-fps=` replaces both.

### load(scene): Promise<void>

Loads the scene without a loading screen.

- `load` resolves before the scene awakes, so a scene with async setup needs
  its own readiness promise.
- After a switch the runtime is already running: `load` replaces the scene
  and keeps the frame-rate cap.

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
