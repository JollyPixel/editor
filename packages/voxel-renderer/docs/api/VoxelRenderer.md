# VoxelRenderer

An actor component for the JollyPixel engine that runs a
[`VoxelView`](./VoxelView.md). It adds the view to its actor, ticks it and
disposes it. It needs the optional peers `@jolly-pixel/ecs` and
`@jolly-pixel/backend.three`.

```ts
import { VoxelRenderer } from "@jolly-pixel/voxel.renderer/engine";

const renderer = actor.addComponentAndGet(VoxelRenderer, {
  focus: cameraActor.node.object3D,
  blocksets,
  document: {
    blocks,
    layers: ["Ground"]
  }
});

renderer.document.world.placeVoxel("Ground", {
  position: { x: 0, y: 0, z: 0 },
  blockId: 1
});
```

## Options

```ts
interface VoxelRendererOptions extends VoxelViewOptions {
  document?: VoxelDocument | VoxelDocumentOptions;
  focus?: THREE.Object3D | null; // null, followed on every update
}
```

A document you pass as an instance outlives the component. One created from
options is disposed with it.

## Properties

```ts
readonly document: VoxelDocument;
readonly view: VoxelView;
focus: THREE.Object3D | null;
regions: RegionLayout | "project"; // "project"
singleDrawMaxFaces: number | "project"; // "project"
```

- `"project"` follows `voxelmap` in `world.context.runtimeOptions`.
- The scene environment, when there is one, sets `view.lighting.blockLightFalloff`
  and `view.lighting.shadowFill`.

## Scene files

`VoxelMapDefinition` declares the `VoxelMap` component of scene files. It draws
the map asset of its `map` slot.

```ts
import { Systems } from "@jolly-pixel/ecs";
import { VoxelMapDefinition } from "@jolly-pixel/voxel.renderer/engine";

const components = new Systems.ComponentDefinitions().register(
  new VoxelMapDefinition()
);
```

```ts
interface VoxelMapSettings {
  castShadow: boolean; // false
  receiveShadow: boolean; // false
  ambientOcclusion: number; // 0
  singleDrawMaxFaces: number | "project"; // "project"
  regions: RegionLayout | "project"; // "project"
  collision: boolean; // false, in play mode only
  layers: Record<string, boolean>; // {}, visibility by layer name
}
```

- `collision` needs the `collider` option, see
  [adding physics](../guides/adding-physics.md#in-a-scene-file).
- Scene actors can attach to a layer or an object with `anchor: true` and follow
  it.
