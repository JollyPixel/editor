# VoxelRenderer

A JollyPixel actor component that runs a [`VoxelView`](../core/VoxelView.md):
it attaches and initializes the view on `awake()`, ticks it on `update()` and
disposes it on `destroy()`. Requires the optional peers `@jolly-pixel/ecs` and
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

renderer.document.world.placeVoxel("Ground", { position: { x: 0, y: 0, z: 0 }, blockId: 1 });
```

## Options

Every [`VoxelViewOptions`](../core/VoxelView.md#options) field, plus:

| Option | Type | Description |
| --- | --- | --- |
| `document` | `VoxelDocument \| VoxelDocumentOptions` | The document to draw, or options for one the renderer creates. |
| `focus` | `THREE.Object3D \| null` | Object whose world position becomes `view.focus` on every update. `null` leaves `view.focus` as it is. |

`logger` defaults to the actor world's logger.

## Properties

```ts
readonly document: VoxelDocument;
readonly view: VoxelView;
focus: THREE.Object3D | null;
regions: RegionLayout | "project";
singleDrawMaxFaces: number | "project";
```

## Ownership

A document passed as an instance stays with its owner: `destroy()` disposes
only the view. A document created from options is disposed with the
component. Pass an instance for a document that outlives the actor, such as a
synchronized one.

## Frame requests

The view's [frame requests](../core/VoxelView.md#frame-requests) call
`world.invalidate()` and then `options.requestFrame` when given. The component
keeps the world rendering while `view.pendingRebuilds` is above zero, so an
on-demand runtime needs no extra wiring.

## Project options

`regions` and `singleDrawMaxFaces` start from the `rendering` options of the
same name, or `"project"` without one. A
[layout](../core/VoxelView.md#rendering-regions) or a face count sets the
value on `view.rendering`. `"project"` reads it from
`world.context.runtimeOptions.voxelmap`, where a missing or unknown `regions`
is `"off"` and a missing `singleDrawMaxFaces` is `0`.

The component compares `world.context.runtimeOptions` by identity on each
update, so replace the object and call `world.invalidate()` to switch every
map that follows the project:

```ts
world.context.runtimeOptions = {
  voxelmap: {
    regions: "xy",
    singleDrawMaxFaces: 256
  }
};
world.invalidate();
```

## Scene environment

On each update, the component copies the scene graph's
`environment.voxel.blockLightFalloff` and `voxel.shadowFill` to
`view.lighting`, so the environment wins over values set on the lighting.
Without an environment the lighting keeps its options. See the engine's environment documentation for the file.

## Occupancy field

### fieldAt(localHeight, output?): ScalarField | null

Tells where the map has blocks, for a mesh shader that draws a shoreline for
example. `output` is one of:

- `"slice"` (default), **Height slice** in the scene inspector: the voxel row
  at `Math.floor(localHeight)`.
- `"footprint"`, **Footprint**: every column that holds a block at any height.

A cell covers one voxel and is 255 where a visible layer has a block, whatever
its shape, and 0 elsewhere. The field has an empty border of at least one cell.
The same object comes back until a visible layer changes.

Returns `null` when there is no block, past 4096 cells on an axis, or for
another `output`.
