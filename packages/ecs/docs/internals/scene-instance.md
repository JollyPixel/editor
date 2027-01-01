# SceneInstance

Keeps the live actors and components of a
[scene file](../systems/scene-file.md), by file id. `FileScene` fills one in
play mode. The scene editor keeps one in edit mode and applies each document
change to it.

```ts
interface SceneInstanceOptions<TContext> {
  world: World<any, TContext>;
  mode: "edit" | "play";
  components: ComponentDefinitions;
  assets: ComponentAssetResolver;
  prefabs?: ScenePrefabs;
  templates?: SceneTemplates; // templates of the scene itself
  sceneId?: string; // asset id of the scene itself
  previewing?: (actorId: string) => boolean; // default none
}

type SceneInstanceEvents = {
  componentBuilt: (built: SceneInstanceComponent) => void;
  componentDropped: (component: ActorComponent) => void;
  anchorsChange: () => void;
};

interface SceneInstanceComponent {
  id: string;
  actorId: string;
  component: ActorComponent;
  preview: boolean; // built by a previewable definition for a preview
}
```

- `assets.resolve` returns `null` for an asset still loading. Call
  `refreshAsset` once it arrives.
- `sceneTemplates(file)` builds the `templates` of a file.
- Edit mode wires no connection and ignores every `render`.

## Reading

- `actor(id)` and `component(id)` return the built one, or `null`. An expanded
  one goes by its path id.
- `actorId(actor)` returns the file id of a built actor, or `null`.
- `actorIds()`, `components()` and `previewedComponents()` iterate what is built.
- `lookup` finds an actor or a component by id like `actor` and `component`,
  then among the persistent ones kept from a previous scene.
- `anchors(actorId)` iterates the anchors of the actor's components.
  `findAnchor(actorId, anchor)` returns the one a `SceneAnchorFile` names, or
  `null`.

### expansion

Reads the files the prefab and template instances expanded, with path ids and
overrides applied:

```ts
interface SceneExpansionReader {
  actor(id: string): SceneActorFile | null;
  component(id: string): SceneComponentFile | null;
  actors(instanceId: string): IterableIterator<SceneActorFile>;
  ownActors(instanceId: string): IterableIterator<SceneActorFile>;
  ownComponents(instanceId: string): IterableIterator<SceneComponentFile>;
  sceneIds(): IterableIterator<string>;
}
```

- `actors` includes those of nested instances, `ownActors` leaves them out.
- `ownComponents` yields the template components of a template instance.
- `sceneIds` yields each scene an instance comes from, once.

## Actors

### add(actors): void

Creates the actors in order. The parent may come from an earlier call. An actor
without a built parent, or with a duplicate id, is skipped with a warning, along
with its subtree.

### remove(id): void

Destroys the actor and its subtree.

### reparent(id, parentId, anchor?): void

Moves the actor, keeping its local transform. `null` is the root. Without
`anchor`, the actor hangs from the parent's origin.

### write(id, { name, visible, layers, transform }): void

Writes these fields to a built actor. Without `layers`, it goes back to layer 0.

### clear(): void

Destroys every actor it built.

## Components

### applyComponent(id, type, data): boolean

Patches a component through its definition's `apply`. Call `rebuildComponent`
when it returns `false`.

### rebuildComponent(actorId, entry): void

Destroys the component with the id of `entry`, if any, and creates it again.

### removeComponent(id): void

Destroys the component.

### refreshAsset(assetId): boolean

Rebuilds every component that references the asset. `false` when there is none.

### refreshPreview(actorIds): void

Rebuilds the components of `previewable` definitions on these actors. Call it
when `previewing` changes for them.

## Instances

### override(instanceId, overrides): void

Replaces the overrides of an instance, or removes them for `undefined`. Only
what changed is patched or rebuilt.

### refresh(sceneId): void

Updates every instance of a scene, and every instance of a template it holds.
Call it when that scene changes. Actors and components are kept when their ids
are unchanged. An error thrown by a definition stops the refresh; the next one
updates the instances it did not reach.

### refreshTemplate(templateId): void

The same for one of the scene's own templates.

## Path ids

`InstancePath` reads and builds the ids of expanded actors and components.
Import it from the package root to keep the rest of ECS out of a bundle.

```ts
class InstancePath {
  static join(instanceId: string, path: string): string;
  static parse(id: string): InstancePath | null; // null for an id with no /

  readonly instanceId: string; // the outermost instance: "a" in "a/b/c"
  readonly path: string; // the rest: "b/c"
  get ownerId(): string; // the instance that expanded it: "a/b"
}
```

`expandedSceneFile(file, prefabs?, sceneId?)` returns the actors of a file with
every instance expanded, without building anything.

## ComponentDefinitions

Beyond `register` and `find`, for code that builds components itself:

- `create(actor, entry, { mode, preview, resolver, components })` builds a
  component from a file entry. `null` for an unknown type.
- `apply(component, type, data)` patches it, or returns `false`.
- `anchors(component)` returns its anchors, or `null`.
- `capture(component)` returns its file entry, or `null`.
- `assets(file)` yields the asset references of the known components.
- `missingAsset(entry, loadable)` returns the first slot that cannot load, or
  `null`.

## Transforms and layers

- `writeSceneTransform(transform, file)` writes a `SceneTransformFile` as a
  local pose. `localSceneTransform(transform)` reads it back.
- `readSceneTransform(pose)` converts a `{ position, quaternion, scale }` pose.
- `composeSceneTransform(transform, target?)` returns the local `Mat4`.
- `readSceneLayers(file)` returns the `LayerMask` of an actor file and throws a
  `RangeError` for bits out of range. `captureSceneLayers(mask)` returns the
  fields to spread into one.
