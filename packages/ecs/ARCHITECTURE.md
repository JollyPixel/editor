# ECS architecture

`@jolly-pixel/ecs` holds the game model: actors, components, scenes and the
world loop. It never draws. A backend implements two ports to put the world on
screen.

## World and backend ports

```mermaid
flowchart TB
    World["World"] --> Scenes["SceneManager"]
    World --> Renderer["Renderer port"]
    Scenes --> Graph["SceneGraph port"]
    subgraph Backend["Backend: backend.three or headless"]
        direction LR
        ThreeRenderer["ThreeRenderer"]
        ThreeGraph["ThreeSceneGraph"]
    end
    Renderer -.-> ThreeRenderer
    Graph -.-> ThreeGraph
```

- A backend types `actor.node`, `sceneManager.graph` and `world.audio` by
  augmenting the top-level `SceneBackend` interface.
- `HeadlessWorld` runs on `HeadlessRenderer` and `HeadlessSceneGraph`, without a
  DOM or a GPU.

Code: `src/systems/`, `src/systems/rendering/`, `src/systems/scene/`.

## Actor

```mermaid
flowchart TB
    Actor["Actor"] --> Transform["Transform<br/>source of truth for the pose"]
    Actor --> Components["ActorComponent list<br/>Behavior and backend components"]
    Actor --> Node["ActorNode<br/>made by the scene graph"]
    Transform -->|"pushes each change"| Node
```

- Math runs on `@jolly-pixel/math` tuples; the API takes `{ x, y, z }` objects.
- A pose written on the node is overwritten by the next transform change.
- A `LiveRef` caches its last lookup, hit or miss, against
  `ActorRegistry.revision`. The registry is told of each actor or component
  added, removed, renamed or moved, and is the only one to bump it.
- `actorInternals` and `lifecycleOf(component)` reach what games must not call:
  awaking, stepping and destroying at once. The package does not export them, and
  they leave the names free for scripts to use.
- `ComponentLifecycle` holds the state of one component: its status, teardowns,
  timers and driven objects. `ActorComponent` is the part games see.

Code: `src/actor/`, `src/components/script/`.

## One frame

```mermaid
flowchart TB
    Begin["sceneManager.beginFrame()<br/>activate loads, destroy removed, awake, start and bind"] --> Fixed["fixedUpdate × schedule.steps"]
    Fixed --> Update["update(deltaTime, alpha)<br/>drawn frames only"]
    Update --> Draw["renderer.draw(graph)"]
    Draw --> End["sceneManager.endFrame()<br/>release stale bindings, destroy pending"]
```

- The world has no accumulator: a runtime's `GameLoop` hands it the schedule.
- Only actors holding a started component with `needUpdate` are visited.

## Scene loading

```mermaid
flowchart TB
    Load["loadScene(scene)"] --> Batch["AssetCoordinator batch<br/>scene.assets"]
    Batch --> Ready["SceneLoad ready"]
    Ready --> Gate{"activation allowed?"}
    Gate -->|"yes"| Active["Active on the next beginFrame()"]
```

`load.done` resolves before the scene's `awake()` runs.

## Scene files

```mermaid
flowchart TB
    File["SceneFile JSON"] --> Play["FileScene<br/>play mode"]
    File --> Edit["Editor document<br/>edit mode"]
    Play --> Instance["SceneInstance<br/>live actors and components"]
    Edit --> Instance
    Instance --> Expansion["SceneExpansion<br/>prefabs, templates, overrides"]
    Definitions["ComponentDefinitions<br/>ScriptDefinition and backend definitions"] --> Instance
    Instance --> Actors["Live actors and components"]
```

- In edit mode a definition builds nothing that runs the game.
- `SceneExpansion` works on files only: it expands prefab and template
  instances, then reports what an override or a refresh changes. `SceneInstance`
  applies that to the live actors, one refreshed instance at a time.
- Component packages contribute definitions and asset loaders by name.

Code: `src/systems/scene/file/`, `src/systems/contributions/`.

See the [glossary](./GLOSSARY.md) and the [API](./README.md#-api).
