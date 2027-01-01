# VoxelWorld

The layers, voxels, objects and templates of a document, at `document.world`.

```ts
const { world } = document;

world.addLayer("Ground");
world.placeVoxel("Ground", { position: { x: 0, y: 0, z: 0 }, blockId: 1 });
world.voxelAt({ x: 0, y: 0, z: 0 }); // { blockId: 1, transform: 0 }
```

Positions are world positions in whole cells.

## Writing voxels

### `placeVoxel(layerName, options): void`

```ts
interface VoxelSetOptions {
  position: Vector3Like;
  blockId: number;
  rotation?: number; // 0, quarter turns around Y, see VoxelRotation
  flipX?: boolean; // false
  flipY?: boolean; // false
  flipZ?: boolean; // false
  merge?: boolean; // false
}
```

Replaces the voxel at `position`. Throws for an unknown layer. `merge` puts
[two shapes in one cell](../guides/shapes.md#two-shapes-in-one-cell).

### `removeVoxel(layerName, { position }): void`

### `placeVoxelBulk(layerName, entries): void`

### `removeVoxelBulk(layerName, entries): void`

Same as above for many voxels, in one command.

### `removeBlocks(blockIds): number`

Removes every voxel of these blocks from every layer. Returns how many cells
changed.

### `transaction(fn): T`

Groups the writes of `fn` into one command per layer and one undo step. Returns
the result of `fn`. When `fn` throws, the writes made before stay.

### `patchVoxels(layerName, patch): void`

The fastest way to write generated terrain:

```ts
import { VoxelPatchBuilder, packVoxel } from "@jolly-pixel/voxel.renderer";

const patch = new VoxelPatchBuilder()
  .push({ x: 0, y: 0, z: 0 }, packVoxel(1, 0))
  .push({ x: 1, y: 0, z: 0 }, packVoxel(2, 0));

world.patchVoxels("Ground", patch.toPatch());
```

`packVoxel(blockId, transform)` takes the `packed` value of a `VoxelTransform`,
or `0`. Push `VOXEL_ABSENT` to clear a cell.

## Reading voxels

Reads return the voxel of the highest visible layer.

### `voxelAt(position): VoxelEntry | undefined`

`undefined` for air. `VoxelTransform.fromPacked(entry.transform)` gives the
rotation and flips.

### `voxelWithLayerAt(position): { entry, layer } | undefined`

### `neighbourVoxel(position, face): VoxelEntry | undefined`

### `countBlocks(): Map<number, number>`

### `countBlock(blockId): number`

Voxels per block over every layer, hidden ones included.

### `resolveSurfaceCell(point, normal, side?): VoxelCoord`

A function of the package. Gives the cell a raycast hit points at: `"front"`
(default) is the empty cell where a new block goes, `"back"` is the cell that was
hit. `point` and `normal` are in world space.

## Layers

```ts
addLayer(name: string, options?: VoxelLayerAddOptions): VoxelLayer;
findLayer(name: string): VoxelLayer | undefined;
layers(): readonly VoxelLayer[]; // top first
updateLayer(name: string, update: VoxelLayerUpdate): boolean;
removeLayer(name: string): boolean;
cloneLayer(name: string): VoxelLayer | undefined;
mergeLayer(sourceName: string, targetName: string): boolean;
moveLayer(name: string, direction: "up" | "down"): void;
moveLayerTo(name: string, toIndex: number): void;
placeLayer(name: string, position: VoxelCoord): void;
translateLayer(name: string, delta: VoxelCoord): void;
transformLayer(name: string, transform: VoxelTransformOptions): void;
```

```ts
interface VoxelLayerAddOptions {
  id?: string; // a random UUID
  visible?: boolean; // true
  compositing?: "composite" | "replace"; // "composite"
  anchor?: boolean; // false, lets scene actors attach to the layer
  properties?: Record<string, any>; // {}
}
```

- `addLayer()` puts the layer on top. A taken name gets a ` (n)` suffix.
- `updateLayer()` takes the same options except `id`, plus `name`.
- In a cell used by several layers, `"composite"` hides the lower voxels only
  under an opaque full block. `"replace"` hides them under any block.
- `mergeLayer()` removes the source layer.
- `transformLayer()` turns and mirrors the voxels around their center.
- Read a layer with `voxelAt()`, `worldBounds()` and `voxelCount`. Write through
  the world, since writes made on a layer are neither synced nor recorded.

## Templates

A template is a group of voxels saved with the world and never drawn. Placing it
copies its voxels into a layer.

```ts
const house = world.templates.createFromLayer("Draft", { name: "House" });

if (house) {
  world.templates.place(house.id, {
    layerName: "Ground",
    position: { x: 40, y: 0, z: 12 },
    transform: { rotation: 1 }
  });
}
```

- `createFromLayer()` takes `bounds` (`{ min, max }`, `max` excluded) to capture
  part of a layer, and `pivot`, the cell that lands on `position`. The pivot is
  the bottom center by default. It returns `undefined` when there is no voxel.
- `place()` replaces existing voxels unless `overwrite` is `false`.
- `templates` is iterable, and has `get(id)` and `remove(id)`.

## Objects

Object layers hold spawn points, trigger zones and other placed data. They are
saved with the world and never drawn.

```ts
world.objectLayers.add("Spawns");
world.objectLayers.addObject("Spawns", {
  id: "player",
  name: "Player",
  x: 4,
  y: 1,
  z: 4,
  visible: true,
  properties: { team: "red" }
});

const spawn = world.objectLayers.findObject("Spawns", "player");
```

- An object may also have a `type`, `width`, `height`, `rotation` in degrees,
  `color`, `locked` and `anchor`.
- `updateObject()`, `moveObject()` and `removeObject()` edit one. They return
  `false` when it does not exist.
- `reorderObject(layerName, objectId, targetId, where)` moves an object
  immediately `"before"` or `"after"` another object in the same layer. It returns
  `false` if either object is missing or the order would stay the same.
  Saving the map preserves the new order.

## Chunk size

### `rechunk(chunkSize): boolean`

Regroups the voxels into chunks of another size. Voxels keep their positions.
Throws a `RangeError` when the size does not fit, which
`fitsChunkSize(chunkSize)` tells beforehand. A layer reaches ±1024 chunks on X
and Z and ±512 on Y.
