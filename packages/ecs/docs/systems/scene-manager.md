# SceneManager

`world.sceneManager` loads [scenes](scene.md) and replaces the current one. The
swap happens between two frames, so any component can request it.

## Loading a scene

```ts
const load = this.actor.world.sceneManager.loadScene(
  new NextLevelScene()
);
```

`loadScene()` returns a `SceneLoad` at once and loads the assets of the scene.
Once they are ready, the scene replaces the current one at the next frame.
Loading another scene cancels a load that is not active yet.

Replacing or unloading a scene destroys its actors except
[persistent roots](../actor/actor.md#persistent-actors).

```ts
interface SceneLoad<TContext> {
  readonly scene: Scene<TContext>;
  readonly status:
    | "requested" | "loading" | "ready" | "active" | "failed" | "cancelled";
  readonly completed: number; // assets loaded so far
  readonly total: number;
  readonly currentAsset: AssetRecord | null;
  readonly error: Error | null;
  readonly done: Promise<void>;
  readonly activationAllowed: boolean; // see Holding activation

  allowActivation(): void;
  cancel(): void;
}
```

`done` resolves when the load is `ready`, before the scene awakes. It rejects
when an asset fails to load or the load is cancelled.

## Holding activation for a transition

Use manual activation when a visual transition must finish before the scene is
replaced:

```ts
const load = sceneManager.loadScene(
  new NextLevelScene(),
  {
    activation: "manual"
  }
);

fade.start();
```

```ts
if (fade.isOpaque) {
  load.allowActivation();
}
```

`allowActivation()` may come before or after loading finishes.

## Loading a scene asset

A script that knows a scene only by its asset ID or path asks the scene
source the game set:

```ts
const load = this.actor.world.sceneManager.loadSceneAsset("levels/level-2");
```

In a JollyPixel project, the ref is the scene's asset ID, or its project path with
or without `.scene.json`. A path stops matching once the scene is renamed or moved.

It takes the options of `loadScene()` and throws when no source is set. The
source turns the ref into a `Scene`:

```ts
sceneManager.sceneSource = {
  scene: (ref) => new Systems.FileScene(
    ref,
    () => loadJSON<Systems.SceneFile>(`${ref}.scene.json`),
    { components }
  )
};
```

## Unloading the current scene

`unloadScene(scene)` destroys the scene and its actors at once when it is the
current one, and cancels its load otherwise. Prefer calling it outside a frame.

```ts
sceneManager.unloadScene(editorScene);
```

## Events

```ts
type SceneEvents = {
  sceneLoadRequested: (load: SceneLoad) => void;
  sceneLoadChanged: (load: SceneLoad) => void; // status, progress or activation
  sceneChanged: (scene: Scene) => void; // the new scene is awake
  sceneDestroyed: (scene: Scene) => void; // right before it is destroyed
};
```

```ts
sceneManager.on("sceneLoadChanged", (load) => {
  loadingBar.set(load.completed, load.total);
});
```

## API

```ts
interface SceneLoadOptions {
  activation?: "automatic" | "manual";
}

interface SceneSource<TContext> {
  scene(ref: string): Scene<TContext>;
}

class SceneManager<TContext> {
  /** The root actors, see ActorTree. */
  readonly tree: ActorTree<TContext>;
  readonly currentScene: Scene<TContext> | null;
  /** The latest load. */
  readonly sceneLoad: SceneLoad<TContext> | null;
  readonly actors: {
    find(persistentId: string): Actor<TContext> | null;
    /** `true` while a component receives updates. */
    readonly updating: boolean;
  };
  sceneSource: SceneSource<TContext> | null;

  loadScene(
    scene: Scene<TContext>,
    options?: SceneLoadOptions
  ): SceneLoad<TContext>;

  loadSceneAsset(
    ref: string,
    options?: SceneLoadOptions
  ): SceneLoad<TContext>;

  unloadScene(scene: Scene<TContext>): void;

  /** First actor with this name, or at this path from the root. */
  findActor(name: string): Actor<TContext> | null;
}
```

## Frame order

1. A ready scene replaces the current one.
2. New actors awake, then new components start.
3. `fixedUpdate()` runs for each fixed step, then `update()`. Actors come before
   the scene.
4. The frame is drawn.
5. Components and actors removed during the frame are destroyed, children first.

Those removed between two frames are destroyed before step 2, so they are never
drawn again.

An actor or component created during a frame is updated from the next one on. An
actor whose components have no `update()` nor `fixedUpdate()` costs nothing per
frame.
