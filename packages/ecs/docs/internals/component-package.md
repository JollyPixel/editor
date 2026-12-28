# Component packages

A package that adds scene component types gives a game their
[definitions](../systems/component-definition.md) and the loaders of the assets
they read. It names an export subpath in the `jollypixel.runtime` field of its
`package.json`, and that subpath exports `RUNTIME_COMPONENTS`:

```json
{
  "jollypixel": {
    "runtime": "./runtime"
  },
  "exports": {
    "./runtime": "./src/runtime/index.ts"
  }
}
```

```ts
import type { Systems } from "@jolly-pixel/ecs";
import { VoxelMapDefinition } from "@jolly-pixel/voxel.renderer/engine";

export const RUNTIME_COMPONENTS: Systems.ComponentPackage = {
  definitions: [new VoxelMapDefinition()]
};
```

The runtime entry holds game code only: no editor forms, no asset rooms.

## API

All of them are members of `Systems`.

```ts
interface ComponentPackage<TLoadContext = unknown> {
  readonly definitions: readonly AnyComponentDefinition[];
  readonly loaders?: readonly AssetLoaderDefinition<TLoadContext>[];
  readonly usesPhysics?: Readonly<Record<string, PhysicsCheck>>;
}

interface AssetLoaderDefinition<TLoadContext = unknown, TValue = unknown> {
  readonly type: AssetType<TValue>;

  create(context: TLoadContext): AssetLoader<TValue>;
}

type PhysicsCheck = (data: Readonly<JSONObject>) => boolean;

type NamedComponentPackage<TLoadContext = unknown> = readonly [
  name: string,
  components: ComponentPackage<TLoadContext>
];

interface ContributedComponents<TLoadContext = unknown> {
  readonly components: ComponentDefinitions;
  readonly loaders: readonly AssetLoaderDefinition<TLoadContext>[];

  usesPhysics(component: Readonly<SceneComponentFile>): boolean;
}
```

`TLoadContext` is what the backend hands each loader. The three.js runtime
passes its `LoadingManager` and names the result `ThreeComponentPackage`.

### contributedComponents(packages): ContributedComponents

Merges the `RUNTIME_COMPONENTS` of several packages, each paired with its
package name. Pass `components` to a `FileScene` and `loaders` to the runtime.

Throws a `TypeError` when two packages declare the same component type or asset
kind, or when a package checks physics for a type it does not declare.

### usesPhysics

Tells, from its scene data, whether a component needs a physics world. The game
attaches one only when a component of its first scene does.

```ts
export const RUNTIME_COMPONENTS: Systems.ComponentPackage = {
  definitions: [RIGID_BODY_DEFINITION, VOXEL_MAP_DEFINITION],
  usesPhysics: {
    [RIGID_BODY_DEFINITION.type]: () => true,
    [VOXEL_MAP_DEFINITION.type]: (data) => data.collision === true
  }
};
```
