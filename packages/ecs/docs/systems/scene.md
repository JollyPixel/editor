# Scene

A `Scene` creates the actors of a level or a menu. Extend it to write one in
code, or build one from JSON with a [`FileScene`](scene-file.md). A world has
one current scene, replaced through the [SceneManager](scene-manager.md).

```ts
import { Systems } from "@jolly-pixel/ecs";

class BattleScene extends Systems.Scene {
  constructor() {
    super("battle", {
      assets: [PlayerBehavior.assets]
    });
  }

  override awake(): void {
    this.world.createActor("Player")
      .addComponent(PlayerBehavior);
  }
}

world.sceneManager.loadScene(new BattleScene());
```

## `new Scene(name, options?)`

```ts
interface SceneOptions {
  assets?: Iterable<AssetReference<unknown> | AssetReferenceGroup>;
}
```

The [assets](../asset.md) are loaded before the scene starts.

## Properties

```ts
readonly name: string;
readonly assets: readonly AssetReference<unknown>[];
readonly logger: Logger; // namespace scene.<name>
world: World;
```

`world` and `logger` are available from `awake()` on, not in the constructor
nor in `prepare()`.

## Hooks

Override the ones you need. In order:

- `prepare()`: before the assets load. Return a promise to fetch something
  first; a rejection fails the load.
- `awake()`: once, when the scene replaces the previous one. Create its actors
  here. Their components awake right after.
- `start()`: once, after every actor is awake and before their components start.
- `fixedUpdate(deltaTime, stepIndex)`: every fixed step, after the actors.
- `update(deltaTime, alpha)`: every drawn frame, after the actors.
- `destroy()`: when the scene is replaced or unloaded, before its actors are
  destroyed.

## assetsToLoad(loadable): Iterable\<AssetReference\>

The assets the scene loads, `assets` by default. Override it when they depend on
what `prepare()` fetched. `loadable.canLoad(reference)` tells whether an asset
can be loaded.
