# Backend ports

`@jolly-pixel/ecs` never imports a renderer. A backend implements two ports,
`SceneGraph` and `Renderer`. `@jolly-pixel/backend.three` does it with three.js.
All types below are members of `Systems`, except `SceneBackend`.

## SceneGraph

Makes a node for every actor. ECS pushes each change to it and never reads the
node back.

```ts
interface SceneGraph {
  createNode(actor: Actor): ActorNode;
  createEnvironment(world: World): SceneEnvironment;
  /** `world.audio` when the world options pass none. */
  createAudio(): WorldAudio;
  /** Removes what the graph holds outside these surviving root nodes. */
  prune(survivors: Iterable<ActorNode>): void;
}

interface ActorNode {
  attach(parent: ActorNode | null): void; // null: at the root
  seat(socket: Readonly<Mat4> | null): void;
  rename(name: string): void;
  show(visible: boolean): void;
  applyLayers(layers: LayerMask): void;
  place(
    position: Readonly<Vec3>,
    quaternion: Readonly<Quat>,
    scale: Readonly<Vec3>
  ): void;
  dispose(): void;
}

interface SceneEnvironment {
  apply(file: Readonly<EnvironmentFile>): void;
  dispose(): void;
}
```

- A socket is an extra matrix between the parent and the local pose, used by
  scene anchors: the global matrix is `parent × socket × local`. `place` always
  receives the local pose.
- `actor.render` holds the [render hints](../actor/actor.md#render-hints) to
  read in `createNode`.
- `prune` runs when a scene is torn down.

## Renderer

```ts
interface Renderer<T> {
  readonly canvas: HTMLCanvasElement;
  readonly renderComponents: readonly RenderComponent[];
  /** The backend's own renderer object. */
  readonly source: T;

  lockAspectRatio(ratio: number): this;
  unlockAspectRatio(): this;
  addRenderComponent(component: RenderComponent): void;
  removeRenderComponent(component: RenderComponent): void;
  observeResize(): void;
  unobserveResize(): void;
  resize(): void;
  draw(graph: SceneGraph): void;
  compiled(): Promise<void>;
  clear(): void;
  dispose(): void;
}

interface RenderComponent {
  readonly depth: number;
  readonly viewport: Viewport | null;

  prepareRender(canvas: CanvasDimensions): void;
}

type RendererEvents<T> = {
  resize: (size: CanvasDimensions) => void;
  draw: (params: { source: T; }) => void;
  compiled: () => void;
};
```

- `World` calls `draw(graph)` once per drawn frame, with the graph of the same
  backend.
- A `RenderComponent` is a camera. `Viewport.full` covers the whole canvas;
  `viewport.pixels(canvas)` and `viewport.aspect(canvas)` convert one to canvas
  pixels.
- `compiled()` resolves once no pipeline is compiling.

## Backend types

A backend registers the types of `actor.node`, `sceneManager.graph`,
`world.audio` and the render components by augmenting `SceneBackend`:

```ts
declare module "@jolly-pixel/ecs" {
  interface SceneBackend {
    node: MyActorNode;
    graph: MySceneGraph;
    audio: MyAudio;
    renderComponent: MyRenderComponent;
  }
}
```

Without a backend, a program sees the interfaces above.

## Headless backend

`HeadlessSceneGraph` keeps no node, and its audio is `{ volume: 1 }`.
`new HeadlessRenderer(canvas)` draws nothing, emits `draw` with a `null` source
and compiles at once. A [HeadlessWorld](../systems/world.md#headlessworld) uses
both by default.
