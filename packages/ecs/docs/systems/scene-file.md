# Scene files

A `SceneFile` describes a tree of actors, each with an ordered list of
components, as plain JSON. `FileScene` turns one into live actors through the
[component definitions](component-definition.md) the game registers.

```ts
import {
  Systems,
  ScriptDefinition,
  loadJSON
} from "@jolly-pixel/ecs";
import {
  CameraDefinition,
  LightDefinition,
  MeshDefinition,
  TextDefinition
} from "@jolly-pixel/backend.three";

const components = new Systems.ComponentDefinitions().register(
  new CameraDefinition(),
  new LightDefinition(),
  new MeshDefinition(),
  new TextDefinition(),
  new ScriptDefinition({ Player: PlayerBehavior })
);

const file = await loadJSON<Systems.SceneFile>("level-1.scene.json");
world.sceneManager.loadScene(
  new Systems.FileScene("Level 1", file, { components })
);
```

Nothing is registered by default: a game ships only the definitions it uses.

## FileScene

A [Scene](scene.md) built from a file.

```ts
type SceneFileLoad = () => Promise<SceneFile>;

class FileScene<TContext> extends Scene<TContext> {
  readonly file: SceneFile;

  constructor(
    name: string,
    file: SceneFile | SceneFileLoad,
    options: {
      components: ComponentDefinitions;
      prefabs?: ScenePrefabs; // see Prefab instances
      sceneId?: string; // asset id of `file`, stops a prefab cycle earlier
    }
  );

  capture(): SceneFile; // see Saving a running scene
}
```

- Given a function, the scene loads its file first, then its assets. Reading
  `file` before then throws.
- The assets of every component are loaded before the scene starts, those of
  prefab and template instances included.
- An unknown component type, or a component with an asset that cannot be
  loaded, is skipped with a warning.
- An actor whose id belongs to a live
  [persistent actor](../actor/actor.md#persistent-actors) is skipped with its
  subtree: the live actor is kept.

## File format

```ts
interface SceneFile {
  version: 1;
  environment: { id: string; kind: "environment"; } | null;
  actors: SceneActorFile[];
  templates?: SceneTemplateFile[]; // see Template instances
}

interface SceneActorFile {
  id: string;
  name: string;
  parentId: string | null;
  visible: boolean;
  layers?: number; // LayerMask bits, default layer 0 only
  transform: {
    position: Vector3JSON;
    rotation: Vector3JSON; // Euler angles in degrees, XYZ order
    scale: Vector3JSON;
  };
  components: SceneComponentFile[];
  prefab?: AssetReferenceData; // see Prefab instances
  template?: SceneTemplateReference; // see Template instances
  overrides?: SceneOverridesFile; // see Overrides
  anchor?: SceneAnchorFile; // see Anchors
  render?: RenderHintsJSON; // { static?: boolean; batch?: boolean; }
}

interface SceneComponentFile {
  id: string;
  type: string;
  data: JSONObject;
  assets: Record<string, AssetReferenceData | null>;
  connections?: SceneConnectionFile[]; // see Connections
  bindings?: Record<string, SceneBindingFile | null>; // see Bindings
}

type ColorJSON = string; // "#rrggbb"
```

- `environment` references an [environment](environment.md) asset; `null`
  renders the `default` preset.
- `actors` lists a parent before its children, and siblings in display order.
- Ids are unique within one file. A built actor takes its file id as its
  `persistentId`.
- A field without `?` is required, even for a default value such as
  `visible: true`.
- `layers` and `render` are the actor's [layers](../actor/actor.md#layers) and
  [render hints](../actor/actor.md#render-hints).

## Prefab instances

An actor with `prefab` is an instance of another scene: the root actors of that
scene are built under it.

```ts
interface ScenePrefabs {
  find(sceneId: string): Readonly<ScenePrefabFile> | null;
}

type ScenePrefabFile = Pick<SceneFile, "actors" | "templates">;
```

- The game passes a `ScenePrefabs` that finds a scene by asset id. A scene it
  does not find leaves the instance empty. ECS loads no prefab itself.
- An expanded actor or component gets the id `<instance id>/<id in its scene>`,
  with one more segment per nested instance. The ids named by its anchors,
  connections and bindings change the same way.
- A scene that contains itself is skipped with a warning.

### Overrides

`overrides` changes what an instance expands. The referenced scene stays as it
is.

```ts
interface SceneOverridesFile {
  actors?: Record<string, SceneActorOverrideFile>; // keyed by path
  components?: Record<string, SceneComponentOverrideFile>; // keyed by path
}

interface SceneActorOverrideFile {
  name?: string;
  visible?: boolean;
  layers?: number;
  transform?: Partial<SceneTransformFile>;
}

interface SceneComponentOverrideFile {
  data?: JSONObject; // top-level fields that replace the component's
  assets?: Record<string, AssetReferenceData | null>;
  bindings?: Record<string, SceneBindingFile | null>;
  connections?: Record<string, Omit<SceneConnectionFile, "id"> | null>; // keyed by connection id
}
```

- A path is the expanded id without the instance id: `door` for the actor
  `door`, `room/lamp` for the actor `lamp` of the nested instance `room`.
- An override replaces only the fields it sets. An unknown path is ignored.
- The overrides of the outermost instance win over those of nested ones.
- A binding in an override names an actor or component of the scene that holds
  the instance. `null` removes the binding.
- A connection in an override adds one to the component, or replaces the one of
  the same id. It names actors and components of the scene that holds the
  instance. `null` removes the connection.

## Template instances

A template holds components and children that many actors share. An actor with
`template` gets them in addition to its own.

```ts
interface SceneTemplateReference {
  id: string;
  scene?: AssetReferenceData; // the scene that holds it, default this file
}

interface SceneTemplateFile {
  id: string;
  name: string;
  components: SceneComponentFile[];
  actors: SceneActorFile[]; // parentId null: under the instance
  render?: RenderHintsJSON; // for every instance and its actors
}
```

- The template's components come before the actor's own.
- Ids and [overrides](#overrides) work as in a prefab instance. The path of a
  template component is its id.
- A template of another scene is found through `ScenePrefabs`.
- A template that is not found leaves the actor with its own components and
  children.

## Anchors

An actor with `anchor` hangs from a named place of a component of its parent,
such as an object of a voxel map, and follows it when it moves.

```ts
interface SceneAnchorFile {
  component: string; // id of a component of the parent
  key: string;
}
```

- The actor's local transform is relative to the anchor.
- While the anchor does not exist, the actor sits at its parent's origin.
- [Reparenting](../actor/actor.md#re-parenting) the actor drops the anchor.

A component publishes its anchors through its
[definition](component-definition.md#anchors).

## Connections

`connections` say what the [signals](../components/signal.md) of a component
do, and which [game signals](../components/signal.md#game-signals) it reacts to.
Each one names a source and what happens when it is emitted.

```ts
type SceneConnectionFile = {
  id: string; // unique among the connections of its component
  once?: boolean; // disconnect after the first emit
} & (
  | { signal: string; } & (Receiver | { emit: SceneGameSignalFile; })
  | { on: SceneGameSignalFile; } & Receiver
);

type Receiver =
  | { target: string; method: string; } // call a component
  | { actor: string; action: SceneActorAction; }; // act on an actor

type SceneActorAction = "show" | "hide" | "toggle" | "destroy";

interface SceneGameSignalFile {
  script: AssetReferenceData;
  name: string; // the SignalEvent constant the script exports
}
```

- `signal` is the field of the component holding a `SignalEvent`. `on` is a
  game signal instead, heard until the component is destroyed.
- `target` and `actor` are ids of the scene, such as the component itself.
- `emit` emits a game signal with the arguments of `signal`.
- `method` is a method of the component, or one of the
  [methods](component-definition.md#componentdefinition) of its definition.
  An `AudioSource` has `play`, `stop`, `pause` and `resume`.

```json
{
  "id": "lever-script",
  "type": "Script",
  "data": { "behavior": "Lever", "properties": {} },
  "assets": { "script": { "id": "scripts-1", "kind": "script" } },
  "connections": [
    { "id": "c1", "signal": "pulled", "target": "door-script", "method": "open" }
  ]
}
```

- They are wired before the actors awake, so a signal emitted in `awake()`
  reaches its targets.
- A method of the component receives the signal's arguments. One of its
  definition, or an action, receives none.
- A missing signal, target, actor, method or script logs a warning.
- A destroyed target stops receiving the signal.
- A [persistent](../actor/actor.md#persistent-actors) actor is connected again
  to the actors of the scene that loads. A `once` connection can then fire again.

## Bindings

`bindings` point a component at another component or actor. Each is keyed by a
name the component that holds it picks.

```ts
type SceneBindingFile =
  | { component: string; output?: string; } // a component, or one of its fields
  | { actor: string; };
```

With `output`, a component reads a field of another one, such as a water shader
reading the shape of a map:

```json
{
  "id": "water-mesh",
  "type": "Mesh",
  "data": {},
  "assets": { "shader": { "id": "water", "kind": "shader" } },
  "bindings": { "banks": { "component": "island-map", "output": "slice" } }
}
```

A target can also be a
[persistent actor](../actor/actor.md#persistent-actors) kept from another scene,
or one of its components.

To read or provide a field from your own component, see
[Scalar fields](component-definition.md#scalar-fields).

Without `output`, a `Script` component fills a
[reference field](../components/behavior.md#sceneproperty), under
`property:<field>`:

```json
{
  "bindings": {
    "property:target": { "actor": "gate" },
    "property:door": { "component": "gate-door" }
  }
}
```

## Saving a running scene

`scene.capture()` returns a `SceneFile` of the world as it is now. Loading it
in a new `FileScene` restores that state, so a save game is a scene file:

```ts
localStorage.setItem("save", JSON.stringify(scene.capture()));

const save = JSON.parse(localStorage.getItem("save")!) as Systems.SceneFile;
world.sceneManager.loadScene(new Systems.FileScene("Level 1", save, { components }));
```

`captureSceneActors(tree, components)` returns the actor files of any
`ActorTree`, such as `world.sceneManager.tree` under a scene written in code.

What is saved:

- Every live actor, those created at runtime included, with
  its name, visibility, layers, local transform and anchor.
- The `@SceneProperty` fields of a [behavior](../components/behavior.md). Its
  other fields are not saved. A `Sound` field is saved when the game loaded its
  sound as an asset; with any other sound, the one from the file is kept.
- Any other component built from the file, with its assets. Its state is saved
  when its definition has a `capture`, otherwise the data it was loaded with.
- A component added by code, when a definition
  [owns](component-definition.md) it. It comes back without its assets, except
  a behavior, which keeps its script and sounds, and a model, which keeps its
  model and shader. A behavior of a script asset is saved once a component of
  the scene has used that script, a model once its asset is loaded.
- A prefab instance as plain actors: the save no longer needs the prefab.
