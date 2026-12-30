# Runtime

`Runtime` boots a game on a canvas: it creates the renderer and the world,
shows a loading screen, then runs the game loop.

```ts
import { Runtime } from "@jolly-pixel/backend.three";

const runtime = await Runtime.create("canvas", {
  assets: {
    catalog: new URL("assets.json", document.baseURI)
  }
});

await runtime.load({
  scene: new GameScene()
});
```

## Runtime.create(target, options?): Promise\<Runtime\>

`target` is a canvas or a CSS selector. The promise rejects when no canvas
matches, the catalog cannot be loaded, or the renderer cannot start.

```ts
interface RuntimeOptions {
  assets?: RuntimeAssetOptions; // empty catalog
  renderer?: ThreeRendererOptions;
  frameRate?: FrameRate; // FrameRate.adaptive()
  loop?: { fixedFps?: number; };
  focusCanvas?: boolean | "viewport"; // true, refocuses the canvas after a click
  includePerformanceStats?: boolean | PerformanceStatsOption; // false
  viewHelper?: boolean; // false, draws an axis gizmo in a corner
  context?: TContext; // your own data, read from world.context
  logger?: Systems.Logger; // writes warnings and errors
}
```

See [Assets](../assets.md) and [ThreeRenderer](../rendering/renderer.md) for
the `assets` and `renderer` options. The other options come from
`RuntimeCore` of `@jolly-pixel/runtime`.

## Properties

```ts
interface Runtime {
  readonly world: Systems.World;
  readonly renderer: ThreeRenderer;
  readonly loop: GameLoop;
  readonly canvas: HTMLCanvasElement;
  readonly overlay: OverlayLayer; // HTML layer above the canvas
  readonly stats: StatsRecorder;
  readonly running: boolean;
}
```

## Methods

### load(options?): Promise\<void\>

Loads the assets and the scene behind the loading screen, then starts the
game. A failure rejects, and shows on the screen.

```ts
interface RuntimeLoadOptions {
  scene?: Systems.Scene;
  assets?: Iterable<AssetReference<unknown>>; // loaded before the scene
  skipLoadingScreen?: boolean; // false
  loadingDelay?: number; // 850, minimum ms on screen
  loadingContainer?: HTMLElement; // document.body
}
```

The screen stays up while shaders compile, for 3 seconds at most. The scene's
`awake()`, `start()` and first updates run behind it.

### start(): void

Starts the world and the loop. `load()` calls it.

### stop(): void

Stops them. `start()` resumes.

### dispose(): void

Stops the game and frees its resources. Do not reuse the runtime.

## Changing scene

```ts
const load = runtime.world.sceneManager.loadScene(new BattleScene());

await load.done;
```

The new scene replaces the current one once its assets are loaded.

## Theming the loading screen

Set CSS variables on the loading container or one of its ancestors:

```css
body {
  --jolly-loading-color: #f5f7ff;
  --jolly-loading-background: #121621;
  --jolly-loading-asset-color: #bac4dc;
  --jolly-loading-progress-start: #4e8cff;
  --jolly-loading-progress-middle: #60c7ff;
  --jolly-loading-progress-end: #87f0d0;
}
```

## Frame rate and time

```ts
import { FrameRate, Runtime } from "@jolly-pixel/backend.three";

const runtime = await Runtime.create("canvas", {
  frameRate: FrameRate.capped(60),
  loop: { fixedFps: 60 }
});

runtime.loop.timeScale = 0.5;
```

- `FrameRate.adaptive()` renders at the display rate, and at half of it while
  the machine cannot keep up.
- `FrameRate.display()` always renders at the display rate.
- `FrameRate.capped(maxFps)` renders at most `maxFps` frames per second.
- `fixedFps` is the rate of `fixedUpdate()`, whatever the render rate.
- A behavior reaches the same loop as `this.actor.world.loop`.
- `timeScale` slows the game down; `0` pauses it. Read
  `world.time.unscaledDelta` in what must keep moving, such as a pause menu.

## Performance HUD

`includePerformanceStats: true` shows the frame rate and draw calls in a
corner. Add the profiler to graph every metric:

```ts
import { Runtime } from "@jolly-pixel/backend.three";

const runtime = await Runtime.create("canvas", {
  includePerformanceStats: {
    position: "top-right",
    profiler: { toggleKey: "F3", hidden: true }
  }
});
```
