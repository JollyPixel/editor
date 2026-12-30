# Golem

`@jolly-pixel/asset.scene/golem` lets a golem open `scene` assets. Its `GOLEM_KINDS` export is what `@jolly-pixel/golem` imports for the kind when the studio lists this package; `golem.open(assetId, "scene")` then returns the class below. Importing the entry adds the kind to the `GolemAssets` interface of `@jolly-pixel/golem.kit`, which types that call.

An agent reaches the same edits through the MCP server: `asset_open` answers the guide in `src/golem/guide.md` and the intents below with their input schema, and `asset_intent` runs one.

## Intents

Each intent runs the method of the same name with its input and answers what the method returns: `addActors`, `addTemplates`, `placeInstances`, `transformActors`, `moveActors`, `removeActors`, `addComponents` and `useEnvironment`.

## `SceneAsset`

The asset for `scene`. Commands are the scene's `SceneCommand`.

### `tree: SceneTreeReader`

The live scene tree: actors and folders, transforms and components. Read actor ids here before editing.

### `read(): SceneSnapshot`

The environment and nodes (actors and folders) as a scene file stores them.

### `addActors({ parentId?, actors }): Promise<AddedActor[]>`

Adds actors with their children and components, then returns `{ id, name }` for each new actor, parents before their children. Await `settled()` before reporting them added.

```ts
const [tower] = await scene.addActors({
  actors: [
    {
      name: "Tower",
      transform: { position: { x: 4, y: 0, z: -2 } },
      components: [{ type: "Light" }],
      children: [{ name: "Roof" }]
    }
  ]
});
await scene.settled();
```

```ts
interface ActorSpec {
  name: string;
  visible?: boolean; // default true
  transform?: Partial<SceneTransformJSON>; // missing fields: position and rotation 0, scale 1
  components?: ComponentSpec[];
  children?: ActorSpec[];
}

interface ComponentSpec {
  type: string;
  data?: SceneComponentJSON["data"]; // default {}
  assets?: Record<string, AssetRef>; // default {}
  references?: Record<string, PropertyRef>; // a Script's reference fields, by name
}

interface PropertyRef {
  actor: string; // name or id
  component?: string; // one of its components, by id, type or behavior name
}

// an asset id, a catalog path such as "models/tree.obj", { id, kind }, or null
type AssetRef = string | { id: string; kind: string; } | null;
```

- `references` name actors already in the scene, not those of the same call. Only
  a `Script` component takes them; another type throws `ComponentSlotError`.
- A `Script`'s `Sound` field is the asset slot `property:<field>` of `assets`.
- Actors and components get ids from `crypto.randomUUID()`.
- `parentId` names the actor or folder the specs go under, by name or id; `null`, the default, is the scene root.
- Each top-level spec becomes one `node-added` command, sent through `apply` in batches of `MAX_BATCH_COMMANDS`.
- Throws `TypeError` and sends nothing when `parentId` is a prefab instance, which cannot hold children.

### `addTemplates({ templates }): Promise<AddedActor[]>`

Adds actor templates and returns `{ id, name }` for each new node, each template before its children. A template holds the components and children its instances share; the game never shows it.

```ts
interface TemplateSpec {
  name: string;
  exported?: boolean; // other scenes can place instances of it; default false
  components?: ComponentSpec[];
  children?: ActorSpec[];
}
```

Each template becomes one `node-added` command.

### `placeInstances({ template, scene?, parentId?, instances }): Promise<AddedActor[]>`

Adds one instance of `template` per entry of `instances` and returns `{ id, name }` for each. An instance follows every later change to its template.

```ts
const crates = await scene.placeInstances({
  template: "Crate",
  instances: [
    { transform: { position: { x: 2, y: 0, z: 0 } } },
    { name: "Big crate", transform: { scale: { x: 2, y: 2, z: 2 } } }
  ]
});
```

```ts
interface InstanceSpec {
  name?: string; // default: the template's name, or its id with scene
  visible?: boolean; // default true
  transform?: Partial<SceneTransformJSON>;
}
```

- Without `scene`, `template` names a template of this scene by name or id, and a name no template has throws `UnknownEntryError`.
- With `scene`, an asset id or catalog path, `template` is the id of a template that scene shares. A non-scene asset throws `KindMismatchError` and an unknown one `UnknownAssetError`.
- `parentId` works as for `addActors`.

### `transformActors({ changes }): Promise<void>`

Sends one `actor-transformed` per `{ actor, transform }` in `changes`. `transform` holds only the fields that change, relative to the parent.

### `moveActors({ actors, parent, before? }): Promise<void>`

Moves `actors` under `parent`, an actor or a folder, `null` for the root, in the given order: before the child `before` names, or after the last child. Each actor keeps its transform, which is relative to its parent, so a moved actor shifts in the world when its new parent is placed elsewhere.

### `removeActors({ actors }): Promise<void>`

Removes `actors` with their descendants. An actor listed with one of its ancestors is removed once.

### `addComponents({ actor, components }): Promise<AddedComponent[]>`

Adds the `ComponentSpec` `components` to `actor` and returns `{ id, type }` for each. Throws `TypeError` for a prefab instance, which takes no components.

### `useEnvironment({ environment }): Promise<SceneEnvironmentJSON>`

Points the scene at an environment asset, given by id or catalog path, and returns its `{ id, kind }` reference; `null` renders the scene with the `default` preset. An asset of another kind throws `KindMismatchError` and an unknown one `UnknownAssetError`, before anything is sent.

### Actors and assets by name

Every actor argument takes a name or an id.

- A name no actor has, or one several actors share, throws `UnknownEntryError`; `error.candidates` lists the sharing actors' ids with their parent's name.
- An asset slot naming no asset id or catalog path throws `UnknownAssetError`.
- Both are thrown before anything is sent.

### Component checks

The studio stores any component `type`, so `apply` and the intent methods check each added component, and each `component-assets-changed`, against the components the studio's editors declare:

- a type no editor declares throws `UnknownComponentError`; `error.known` lists the declared types;
- a slot the type does not have, or an asset of another kind, throws `ComponentSlotError`.

This entry exports both errors.

Nothing is sent when either is thrown.

### Locked nodes

A node's `locked` flag is set by a person in the editor: the node and everything under it can no longer be moved in the hierarchy, nor selected or transformed in the viewport. `apply` and the intent methods do not check it, so a batch that edits a locked node is applied; read `tree.isLocked(id)` to respect it. `isLocked` also takes the path id of an actor inside an instance and answers for that instance, while `tree.holdsLock(id)` tells whether the node itself carries the flag.

### Focus

After each batch, the golem's selection presence (`actor`) moves to the last actor the batch touched, so the scene editor shows it the way it shows a person's selection.

## How it works

- Each method's input type, such as `AddActorsInput`, is the output type of the zod schema its intent parses (`SceneInputs.ts`), built from the scene command schemas, so the SDK and the intents take the same input.
- `SceneAsset.guard` checks added components against `SceneComponentTypes`, which parses the scene components each kind package declares out of the studio's `project-manifest.json` (`studio.kindPackages`, which the kit leaves untyped). The component definitions only load in a browser, so the golem cannot read them.
