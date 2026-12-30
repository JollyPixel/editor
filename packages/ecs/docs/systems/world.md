# World

The `World` ties the [scenes](scene-manager.md), rendering, input and audio
together and runs the frame loop. A game has one, reached as `actor.world` from
a component and `scene.world` from a scene.

```ts
export class PlayerBehavior extends Behavior {
  @SceneProperty({ type: "Sound" })
  jump: Sound | null = null;

  update() {
    const { input, audio } = this.actor.world;

    if (input.keyboard.wasJustPressed("Space") && this.jump !== null) {
      audio.play(this.jump);
    }
  }
}
```

A three.js game gets its world from the `Runtime` of
`@jolly-pixel/backend.three`. To build one yourself, see
[Running a world yourself](#running-a-world-yourself).

## Properties

```ts
interface World<T, TContext> {
  readonly sceneManager: SceneManager<TContext>;
  input: Input; // keyboard, mouse, gamepad and touch
  audio: BackendAudio;
  renderer: Renderer<T>;
  assetCoordinator: AssetCoordinator;
  context: TContext; // your own data, `this.context` in a component
  readonly time: WorldTime;
  readonly timers: Timers;
  readonly logger: Logger;
  loop: GameLoop; // set by the runtime
}
```

Reading `loop` throws when no runtime drives the world, as in a
[`HeadlessWorld`](#headlessworld) or a world you
[run yourself](#running-a-world-yourself).

### createActor(name, options?): Actor

Creates an [actor](../actor/actor.md#creating-an-actor), at the root of the
scene unless `options.parent` is set.

## Fixed and drawn updates

- `fixedUpdate(deltaTime, stepIndex)` runs at a constant rate, 60 times per
  second by default, so zero, one or several times per frame. Use it for physics
  and game logic.
- `update(deltaTime, alpha)` runs once per drawn frame. Use it for cameras,
  animation and anything visual.
- Both see each key or button press once, even in slow motion.

Something moved in `fixedUpdate` looks choppy when drawn at another rate.
Interpolate it in `update` with `alpha`, the progress from the last fixed step to
the next one, in `[0, 1)`:

```ts
import { Interpolated, lerpNumber } from "@jolly-pixel/loop";

class Mover extends Behavior {
  speed = 4;
  #x = new Interpolated(0, lerpNumber);

  fixedUpdate(deltaTime: number) {
    this.#x.push(this.#x.current + (this.speed * deltaTime));
  }

  update(_deltaTime: number, alpha: number) {
    this.actor.transform.local.position = { x: this.#x.at(alpha), y: 0, z: 0 };
  }
}
```

`world.loop`, the `GameLoop` of `@jolly-pixel/loop`, sets the rates and the speed
of time:

```ts
const { loop } = this.actor.world;

loop.scheduler.fixedFps = 120; // fixed updates per second, 60 by default
loop.timeScale = 0.5; // slow motion
loop.pause(); // until loop.resume()
```

The loop outlives the scene: what you set stays in the next one, and so does a
listener unless the component removes it:

```ts
this.addTeardown(
  loop.subscribe("panic", ({ droppedMs }) => console.warn(`dropped ${droppedMs}ms`))
);
```

In an `@EditorPreview` behavior it is the scene editor's own loop, so check
`previewing` before changing it.

## Time

`world.time`, in seconds:

```ts
interface WorldTime {
  readonly delta: number; // game time since the last update, 0 while paused
  readonly unscaledDelta: number; // real time since the last update
  readonly elapsed: number; // game time so far
  readonly unscaledElapsed: number; // real time so far
  readonly fixedElapsed: number; // game time covered by fixed steps
}
```

Game time follows `timeScale`. Real time ignores it: use it for cameras and
menus that keep their speed in slow motion and while paused.

```ts
const { time } = this.actor.world;

if (time.fixedElapsed - this.lastShot >= 2) {
  this.lastShot = time.fixedElapsed;
}
```

## Timers

In a component, use
[`schedule`](../actor/actor-component.md#timers), which cancels its timers with
the component. `world.timers.schedule(seconds, callback, options?)` is the same
for code outside a component.

```ts
const timer = world.timers.schedule(2, () => spawnWave(), { repeat: true });
timer.cancel();
```

Timers count game time. A negative delay, or a repeating timer without delay,
throws a `RangeError`.

## Events

```ts
type WorldEvents = {
  beforeFixedUpdate: (deltaTime: number) => void;
  afterFixedUpdate: (deltaTime: number) => void;
  beforeUpdate: (deltaTime: number) => void;
  afterUpdate: (deltaTime: number) => void; // after the frame is drawn
  invalidate: () => void; // a frame is needed, see Rendering on demand
};
```

```ts
world.on("afterUpdate", () => stats.update());
```

## Rendering on demand

A runtime created with `renderOnDemand` stops drawing while nothing changes.
Tell it when a frame is needed. Both calls are harmless without that option.

- `invalidate()` asks for one frame. Call it after a change made outside a
  frame, such as in a network callback.
- `keepAlive(predicate)` keeps frames coming while the predicate returns `true`,
  and returns a function that removes it.
- `animating` is `true` while any predicate does. A pending timer counts as one.

```ts
this.addTeardown(
  this.actor.world.keepAlive(() => this.fading)
);
```

## HeadlessWorld

A `World` without a canvas, a DOM or a GPU, for tests and simulations:

```ts
const world = new Systems.HeadlessWorld();
const actor = world.createActor("player");
```

It takes the options of a `World`, all optional, and a `renderer`. By default it
draws nothing, reports no input and has an empty asset catalog.

## Running a world yourself

Only needed without a runtime.

```ts
import { FrameScheduler } from "@jolly-pixel/loop";

const world = new Systems.World(renderer, { graph, assetCoordinator });
const scheduler = new FrameScheduler({ fixedFps: 60, maxFps: 144 });

world.connect();
world.start();

function loop(now: number) {
  const exited = world.tick(scheduler.advance(now));
  if (!exited) {
    requestAnimationFrame(loop);
  }
}

requestAnimationFrame(loop);
```

```ts
interface WorldOptions {
  /** Mirrors the actors on the backend, such as a `ThreeSceneGraph`. */
  graph: SceneGraph;
  /** Loads the assets scenes declare. */
  assetCoordinator: AssetCoordinator;
  /** @default created from the canvas */
  input?: Input;
  /** @default created by the graph */
  audio?: WorldAudio;
  /** @default {} */
  context?: TContext;
  /** Lets the input system request an exit. @default false */
  enableOnExit?: boolean;
  /** Without `logger`, writes every level and namespace. @default false */
  debug?: boolean;
  /** @default a logger that writes warnings and errors */
  logger?: Logger;
}
```

- `connect()` and `disconnect()` attach and detach input and canvas resizing.
- `start()` and `stop()` allow or prevent ticks.
- `tick(schedule)` runs one frame. It returns `true` when an exit was requested.
- `dispose()` stops the world and releases the renderer. Call it when a world is
  dropped: browsers limit the number of live GPU contexts.
