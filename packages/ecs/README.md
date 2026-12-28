<p align="center">
  <img src="./docs/banner.png" alt="JollyPixel">
</p>

Renderer-agnostic actor, component and scene framework

## 📌 About

Minimal and opinionated [ECS][ecs] inspired by [Superpowers][superpowers] and [Craftstudio][craftstudio].

## 💃 Getting Started

This package is available in the Node Package Repository and can be easily installed with [npm][npm] or [yarn][yarn].

```bash
$ npm i @jolly-pixel/ecs
# or
$ yarn add @jolly-pixel/ecs
```

## 🧱 Backends

ECS draws nothing itself. `@jolly-pixel/backend.three` draws the world with three.js and adds the renderers, cameras, lights, audio, UI and the browser `Runtime`. A [`HeadlessWorld`](./docs/systems/world.md#headlessworld) runs without a canvas, a DOM or a GPU.

The public API takes plain `Vector3Like`, `QuaternionLike` and `EulerLike` objects, so any `{ x, y, z }` object works, including a three.js `Vector3`.

## 📚 API

### ⚙️ Systems

Systems drive the game loop and manage shared resources such as assets. They operate on actors and their components each frame.

- [World](./docs/systems/world.md): the game loop, time, timers and access to input, audio and scenes.
  - [Scene](./docs/systems/scene.md): creates the actors of a level or a menu.
  - [SceneManager](./docs/systems/scene-manager.md): loads scenes and replaces the current one.
  - [Scene files](./docs/systems/scene-file.md): scenes, prefabs and saves as JSON, built by `FileScene`.
    - [Component definitions](./docs/systems/component-definition.md): use your own components in scene files.
  - [Environment](./docs/systems/environment.md): the sky, lights, fog and tone mapping a scene renders in, with built-in presets.
  - [Logger](./docs/systems/logger.md): leveled, namespaced logging and timed steps.
- [Assets](./docs/asset.md): scene asset declarations and synchronous reads.

<details>
<summary>Code Example</summary>

```ts
import { Systems } from "@jolly-pixel/ecs";

const game = new Systems.World(new Systems.HeadlessRenderer(canvas), {
  enableOnExit: true,
  graph: new Systems.HeadlessSceneGraph(),
  assetCoordinator
});

game.connect();
```

</details>

### 🎭 Actor

An Actor is a named node in the scene tree that holds a Transform, a list of Components, and a
dictionary of Behaviors. ECS uses the name *Actor* (inspired by [Superpowers][superpowers]) instead of the traditional *Entity* term.

- [Actor](./docs/actor/actor.md): the entity itself, holding its
  transform, components, and behaviors.
  - [Transform](./docs/actor/actor-transform.md): the actor's position,
    orientation and scale, in local or global space.
  - [ActorTree](./docs/actor/actor-tree.md): tree structure that
  manages parent-child actor relationships and provides pattern-based
  lookups.
  - [Live references](./docs/actor/live-ref.md): components and actors looked up as they come and go.

<details>
<summary>Code Example</summary>

```ts
const player = world.createActor("Player");
player.transform.local.position = { x: 0, y: 1, z: 0 };

const child = world.createActor("Weapon", {
  parent: player
});

player.destroy();
```

</details>

#### 🧩 Components

Components are data and logic units attached to an Actor.

- [ActorComponent](./docs/actor/actor-component.md): the base class all components extend.
  - [Signals](./docs/components/signal.md): lightweight pub/sub event emitter for actor-level communication (Godot-inspired signals).
- [Tween](./docs/motion/tween.md): an eased motion over time, for platforms and doors.
- [Behavior](./docs/components/behavior.md): script components with a property system and decorator-driven initialization.

<details>
<summary>Code Example</summary>

```ts
import { Behavior, SceneProperty, SignalEvent } from "@jolly-pixel/ecs";

export class PlayerBehavior extends Behavior {
  readonly moved = new SignalEvent();

  @SceneProperty({ type: "number" })
  speed = 5;

  update(deltaTime: number) {
    if (this.actor.world.input.keyboard.isDown("ArrowUp")) {
      this.actor.transform.moveForward(this.speed * deltaTime);
      this.moved.emit();
    }
  }
}

world.createActor("player")
  .addComponent(PlayerBehavior, { properties: { speed: 8 } });
```

</details>

## 🧪 Benchmarks

The suites measure `World#tick()` over static and updating actors, actor
churn and `findComponent`, `ActorTree` lookups and `Transform` moves. They run
on a world with no-op renderer and input on a `HeadlessSceneGraph`, so the
numbers leave out any backend and the GPU.

```bash
pnpm --filter @jolly-pixel/ecs bench -- --allocations
```

Filtering and measurement rules are documented by `@jolly-pixel/bench`.

## Contributors guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

Once you have finished your development, check that the tests (and linter) are still good by running the following script:

```bash
$ pnpm run test
$ pnpm run lint
```

> [!CAUTION]
> In case you introduce a new feature or fix a bug, make sure to include tests for it as well.

### 📦 Internals

For backends, editors and packages that extend ECS:

- [Backend ports](./docs/internals/backend.md): what a renderer implements.
- [Component packages](./docs/internals/component-package.md): the component definitions and asset loaders a package gives a game.
- [SceneInstance](./docs/internals/scene-instance.md): the live actors of a scene file, as the scene editor edits them.
- [Script definition](./docs/internals/script-definition.md): how scene files store and preview behaviors.

## License

MIT

<!-- Reference-style links for DRYness -->

[ecs]: https://en.wikipedia.org/wiki/Entity_component_system
[superpowers]: https://github.com/superpowers
[craftstudio]: https://sparklinlabs.itch.io/craftstudio
[signals]: https://docs.godotengine.org/en/stable/getting_started/step_by_step/signals.html
[npm]: https://docs.npmjs.com/getting-started/what-is-npm
[yarn]: https://yarnpkg.com
[contributing]: ../../CONTRIBUTING.md
