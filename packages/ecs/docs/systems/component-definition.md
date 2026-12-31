# Component definitions

A `ComponentDefinition` builds one component `type` of a
[scene file](scene-file.md). Write one to use your own component in scene
files. Behaviors do not need one: `ScriptDefinition` builds them all.

A definition for a `Skin` component, which takes a texture:

```ts
const skin: Systems.ComponentDefinition<
  null,
  Skin,
  { texture: THREE.Texture; }
> = {
  type: "Skin",
  assets: { texture: TEXTURE_ASSET },
  parse: () => null,
  create: (actor, _data, context) => actor.addComponentAndGet(Skin, {
    texture: context.assets.resolve("texture")
  })
};

const components = new Systems.ComponentDefinitions().register(skin);
```

`register(...definitions)` throws when a type is already registered.
`find(type)` returns a definition, or `null`.

## ComponentDefinition

```ts
interface ComponentDefinition<TData, TComponent extends ActorComponent, TAssets> {
  readonly type: string;
  readonly className?: string;
  readonly assets?: { [TSlot in keyof TAssets]: AssetType<TAssets[TSlot]> };
  readonly previewable?: boolean;
  readonly methods?: Record<string, (component: TComponent) => void>;

  parse(data: Readonly<JSONObject>): TData;
  create(
    actor: Actor,
    data: TData,
    context: ComponentContext<TAssets>
  ): TComponent | null;
  apply?(component: TComponent, data: TData): boolean | void;
  owns?(component: ActorComponent): component is TComponent;
  capture?(component: TComponent, stored: Readonly<JSONObject>): JSONObject;
  captureReferences?(component: TComponent, ids: ComponentIds, stored: Readonly<SceneComponentFile>): ComponentReferences;
  relink?(component: TComponent, bindings: ComponentBindings): void;
  anchors?(component: TComponent): ComponentAnchors;
  slotType?(slot: string, reference: AssetReferenceData): AssetType<unknown> | null;
}

interface ComponentReferences {
  readonly assets: Record<string, AssetReferenceData | null>;
  readonly bindings: Record<string, SceneBindingFile | null>;
}

interface ComponentContext<TAssets> {
  readonly mode: "edit" | "play";
  readonly preview: boolean;
  readonly assets: ComponentAssets<TAssets>;
  readonly bindings: ComponentBindings; // see Scalar fields
}
```

- `parse` turns the stored `data` into the definition's own, with a default for
  each missing or mistyped field. `new ComponentData(data)` helps: its
  `number`, `string`, `boolean` and `color` readers take a key and a fallback,
  `choice` also takes a record keyed by the accepted values, and `object(key)`
  returns a nested `ComponentData` or `null`.
- `create` builds the component, or returns `null` for none. In `"edit"` mode,
  build nothing that runs the game.
- `assets` gives the type of each asset slot. Filled slots are loaded before
  the scene starts.
- `slotType` gives the type of a slot that `assets` cannot list, or `null`.
- `apply` patches a live component with new data. Without it, or when it returns
  `false`, the component is rebuilt.
- `capture` writes the state of a live component as `data`, for
  [saving](scene-file.md#saving-a-running-scene). `stored` is the data it was
  built with, or `{}`.
- `captureReferences` writes the asset slots and the
  [bindings](scene-file.md#bindings) to save over those the component was built
  with; `null` removes one, and a name left out is kept. `ids(target)` gives the
  saved id of a component, or `null` when it is not saved. `stored` is the entry
  the component was built from, with empty `data` and `assets` for one added by
  code.
- `relink` runs in the scene editor on a previewed component when a target of its
  bindings is built again. Read the binding again if you hold its target.
- `owns` tells whether a component added by code is one this definition saves.
  Refuse a subclass: it would come back as its base class.
- `className` is the class name scripts import. The scene editor needs it to
  check [`@Requires`](../components/behavior.md#requires).
- `methods` are what a [scene connection](scene-file.md#connections) can call on
  the component by name, such as `play: (source) => source.play()`. They come
  before a method of the component with the same name.
- `previewable` components are rebuilt with `context.preview` set to `true`
  while the scene editor previews their actor.

## Assets

### context.assets.resolve(slot): TAssets[slot] | null

The loaded asset of a slot listed in `assets`. `null` when the slot is empty or
the asset is still loading in an editor.

### context.assets.has(slot): boolean

Whether the slot refers to an asset, loaded or not.

### context.assets.reference(slot): AssetReferenceData | null

The `{ id, kind }` stored in the slot, or `null` when it is empty.

### context.assets.resolveSlot(slot, type): TValue | null

The same for a slot `assets` does not list. `null` when it holds another kind of
asset.

## Anchors

A definition with `anchors` publishes named places other actors can
[hang from](scene-file.md#anchors).

```ts
interface ComponentAnchors {
  list(): Iterable<ComponentAnchor>;
  subscribe(listener: () => void): () => void;
}

interface ComponentAnchor {
  key: string; // unique within the component, stable across asset edits
  label: string;
  kind: string; // such as "layer" or "object"
  pose: {
    position: Vector3JSON; // relative to the component's actor
    rotation: Vector3JSON; // Euler angles in degrees, XYZ order
  };
}
```

Call the subscribed listeners when an anchor is added, removed or moved.

## Scalar fields

A component gives others a grid of values, such as the shape of a map at some
height, by implementing `ScalarFieldSource`:

```ts
interface ScalarFieldSource extends ActorComponent {
  readonly fieldOutputs: Readonly<Record<string, string>>; // label of each output
  fieldAt(localHeight: number, output: string): ScalarField | null;
}

interface ScalarField {
  readonly data: Uint8Array; // width * height values, 0 to 255, rows along +Z
  readonly width: number; // samples along X
  readonly height: number; // samples along Z
  readonly originX: number; // minimum corner, in local units
  readonly originZ: number;
  readonly sizeX: number; // extent of the whole field, in local units
  readonly sizeZ: number;
}
```

- `localHeight` is a Y coordinate in the space of the source's actor.
- `fieldAt` returns `null` when it has nothing at that height. Return the same
  object until its content changes.

The reading component calls `context.bindings.field(name)` with the name of its
[binding](scene-file.md#bindings). It returns `{ source, output }`, or `null`
when nothing is bound. Call it on each use: the source may be built later or
removed. Never write to `data`.

`context.bindings.reference(name)` returns a binding as a whole:
`reference.resolve()` gives the live actor or component, or `null`. Call it once
the scene is built, such as from `bind()`.
