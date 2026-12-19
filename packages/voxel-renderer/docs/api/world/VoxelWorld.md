# VoxelWorld

The voxel layers, object layers and templates of a document, exposed as
`document.world`. Every edit goes through it. Layers stack by `rank` and store
their voxels in fixed-size [chunks](./VoxelChunk.md).

```ts
const { world } = document;

world.addLayer("Ground");
world.placeVoxel("Ground", { position: { x: 0, y: 0, z: 0 }, blockId: 1 });
world.voxelAt({ x: 0, y: 0, z: 0 }); // { blockId: 1, transform: 0 }
```

## Coordinates and values

```ts
interface VoxelCoord {
  x: number;
  y: number;
  z: number;
}

interface VoxelEntry {
  blockId: number;
  transform: number;
  partner?: VoxelPart; // the second shape of a merged cell
}

interface VoxelPart {
  blockId: number;
  transform: number;
}
```

Any `THREE.Vector3Like` works where a `VoxelCoord` is expected. `blockId` is a
[`BlockDefinition`](../blocks/BlockDefinition.md) id; `0` is air and is never
stored. `transform` is a packed [`VoxelTransform`](./VoxelTransform.md). Reads
build a new entry each time, so compare entries by value. Allocation-free reads
return [packed voxels](./VoxelChunk.md#packed-voxels).

### Merged cells

A merged cell holds two shapes, each with its own block and transform, for
example a stone `slabBottom` under a wood `slabTop`. The second shape is the
entry's `partner`. A merged cell counts as one voxel; removing it removes both
shapes. Which shape is `partner` does not depend on the order they were
placed in.

The world stores any pair it is given. Whether two shapes complement each
other, filling the cell exactly once, is checked by
[`VoxelView.canMergeVoxelPart()`](../core/VoxelView.md#merging-shapes)
before writing.

`mergedCell(existing, packed)` gives the `{ packed, partner }` cell a
`merge: true` placement of `packed` produces over the `existing` cell: the
two shapes when `existing` holds one other voxel, `packed` alone otherwise.

#### `floorVoxelPosition(point: VoxelCoord): VoxelCoord`

The cell containing `point`; each component is floored, so `-0.2` gives `-1`.

#### `resolveSurfaceCell(point: VoxelCoord, normal: VoxelCoord, side?: "front" | "back"): VoxelCoord`

The cell on one side of a surface hit, such as a raycast result. `"front"`
(default) is the empty cell the surface faces, where a new block goes. `"back"`
is the cell that owns the surface. Works on slanted faces such as ramp slopes.

## Constructor

```ts
new VoxelWorld(chunkSize?: number) // default: 16
```

`chunkSize` must be one of `CHUNK_SIZES`, the powers of two from 1 to 1024,
otherwise it throws a `RangeError`. `isChunkSize(value)` checks a value. A
[`VoxelDocument`](../core/VoxelDocument.md) creates its world for you.

| Property | Type | Description |
| --- | --- | --- |
| `chunkSize` | `number` | Read-only. Loading a world or [`rechunk()`](#chunk-size) changes it. |
| `objectLayers` | `VoxelObjectLayers` | See [voxel objects](#voxel-objects). |
| `templates` | `VoxelTemplates` | See [voxel templates](./VoxelTemplates.md). |
| `voxelCount` | `number` | Stored voxels in every layer, visible or not. |

## Events

```ts
type VoxelWorldEvents = {
  command: (command: VoxelWorldContentCommand) => void;
};
```

Every method that changes layers, voxels, object layers, templates or the chunk size emits one
[command](../core/commands.md) on `"command"`. `VoxelDocument` forwards these
as local commands. `mergeAllLayers()` and `clear()` emit nothing.

## Layers

Layer methods take names; commands carry layer ids.

#### `addLayer(name: string, options?: VoxelLayerAddOptions): VoxelLayer`

Adds a layer on top of the stack. A taken name gets a ` (n)` suffix. See
[`VoxelLayer`](./VoxelLayer.md#options) for the options. `options.id` replaces
the random UUID; an id already in use adds nothing and returns that layer.

#### `findLayer(name: string): VoxelLayer | undefined`

#### `findLayerById(id: string): VoxelLayer | undefined`

#### `layers(): readonly VoxelLayer[]`

All layers, top of the stack first.

#### `uniqueLayerName(base: string): string`

`base`, or `base (n)` with the first free `n`.

#### `updateLayer(name: string, update: VoxelLayerUpdate): boolean`

Changes `name`, `visible`, `anchor`, `compositing` or `properties`. A taken name gets a
` (n)` suffix. Returns `false` for an unknown layer.

#### `removeLayer(name: string): boolean`

Returns `false` for an unknown layer.

#### `moveLayer(name: string, direction: "up" | "down"): void`

One step up or down the stack. Does nothing at the end of the stack.

#### `moveLayerTo(name: string, toIndex: number): void`

Moves the layer to an index of `layers()`, where `0` is the top. The index
is truncated and clamped to the stack. A move to the current index emits
nothing.

#### `cloneLayer(name: string, options?: Partial<VoxelLayerOptions>): VoxelLayer | undefined`

Copies a layer and its voxels under a new id, directly above the source.
Without `options.name` the copy is named `"<name> (1)"`, `"<name> (2)"` and so
on; a taken name is de-duplicated the same way. Returns `undefined` for an
unknown layer.

#### `mergeLayer(sourceName: string, targetName: string): boolean`

Merges the source into the target and removes the source. Where both hold a
voxel, the layer higher in the stack wins. The target keeps its visibility and
position; its own `properties` win over the source's. Returns `false` when a
layer is unknown or both names are the same layer.

#### `mergeAllLayers(options?: { except?: Iterable<string> }): VoxelLayer[]`

Collapses the layers into the lowest one, higher voxels winning. Layers named
in `except` keep their place; each run of layers between them merges into its
own lowest layer. Returns the remaining merged layers, top first. Emits no
command.

#### `placeLayer(name: string, position: VoxelCoord): void`

#### `translateLayer(name: string, delta: VoxelCoord): void`

Move the layer, and its voxels with it, in world space.

#### `rebaseLayer(name: string, position: VoxelCoord): void`

Moves the layer origin to `position` and keeps every voxel at the same world
position.

#### `transformLayer(name: string, transform: VoxelTransformOptions): void`

Turns and mirrors the layer content around the center of its voxels; the layer
position does not change. Applying the inverse restores the voxels exactly.
One command and one recorded write. Does nothing for the identity
transform or an empty layer.

The layer methods above that return nothing do nothing for an unknown layer.

#### `rankBetween(lower: string | null, upper: string | null): string`

A layer `rank` strictly between two ranks, for building a `"layer-moved"`
command by hand. `null` stands for the bottom or the top of the stack.

## Chunk size

#### `rechunk(chunkSize: number): boolean`

Regroups every voxel into chunks of another size. Voxels keep their positions,
so undo steps recorded before still apply. Returns `false` when the world
already has this size, and throws a `RangeError` when `fitsChunkSize()` is
`false`. View distances counted in chunks cover more voxels with larger chunks.

#### `fitsChunkSize(chunkSize: number): boolean`

Whether `chunkSize` is valid and keeps every chunk in range: ±1024 chunks on X
and Z and ±512 on Y, from the layer origin.

## Reading voxels

Reads look through the layers from the top and return the first visible voxel.
Rendering follows each layer's
[`compositing`](./VoxelLayer.md#options) instead.

#### `voxelAt(position: Vector3Like): VoxelEntry | undefined`

`undefined` for air.

#### `packedAt(position: Vector3Like): PackedVoxel`

`VOXEL_ABSENT` for air. The first shape only on a merged cell.

#### `voxelWithLayerAt(position: Vector3Like): { entry: VoxelEntry; layer: VoxelLayer } | undefined`

Also returns the layer the voxel comes from.

#### `neighbourVoxel(position: Vector3Like, face: Face): VoxelEntry | undefined`

The voxel next to `position` on the given face.

#### `countBlocks(): Map<number, number>`

#### `countBlock(blockId: number): number`

Voxel counts per block id over every layer, visible or not.

## Writing voxels

Positions are world positions. Each call emits one command and one recorded
write unless it runs inside a transaction. Placing a voxel in an unknown layer throws;
removing from one does nothing.

#### `placeVoxel(layerName: string, options: VoxelSetOptions): void`

Places a voxel and emits a one-cell `"voxels-patched"`.

```ts
interface VoxelSetOptions extends VoxelTransformOptions {
  position: Vector3Like;
  blockId: number;
  merge?: boolean; // default: false
}
```

`rotation`, `flipX`, `flipZ` and `flipY` are the
[`VoxelTransform` options](./VoxelTransform.md#options). A voxel replaces
both shapes of a merged cell. With `merge`, a voxel set on an occupied cell
that is not merged yet becomes its second shape instead; on any other cell it
is written as usual.

```ts
world.placeVoxel("Ground", { position, blockId: kSlabBottom });
world.placeVoxel("Ground", { position, blockId: kSlabTop, merge: true });
```

#### `removeVoxel(layerName: string, options: { position: Vector3Like }): void`

Removes both shapes of a merged cell and emits a one-cell `"voxels-patched"`.

#### `placeVoxelBulk(layerName: string, entries: VoxelSetOptions[]): void`

#### `removeVoxelBulk(layerName: string, entries: { position: Vector3Like }[]): void`

One `"voxels-patched"` command for the whole batch, holding every entry as
written: a merged entry goes out as the cell it produced. An empty batch emits
nothing.

```ts
world.placeVoxelBulk("Ground", [
  { position: { x: 0, y: 0, z: 0 }, blockId: 1 },
  { position: { x: 1, y: 0, z: 0 }, blockId: 2, rotation: VoxelRotation.CW90 }
]);
```

#### `removeBlocks(blockIds: Iterable<number>): number`

Removes every voxel of the given blocks from every layer, for example after
deleting a block. A merged cell that keeps one shape of another block keeps
that shape. Returns how many cells it changed.

#### `transaction<T>(fn: () => T): T`

Runs `fn` and returns its result. Writes land immediately; the commands they
emit are held until `fn` returns and go out as one `"voxels-patched"` per
layer, holding only the cells that changed. The transaction is one history
step. Transactions nest. If `fn` throws, the writes made so far are still
emitted.

```ts
world.transaction(() => {
  for (const cell of island) {
    world.placeVoxel("Ground", { position: cell, blockId: 1 });
  }
});
```

#### `patchVoxels(layerName: string, patch: VoxelPatch): void`

The fastest way to write generated terrain. Emits one `"voxels-patched"`
holding a copy of the patch.

Build the [`VoxelPatch`](../core/commands.md#voxel-patches) with a
`VoxelPatchBuilder`. `VOXEL_ABSENT` removes a voxel, and a third argument
gives the second shape of a merged cell.

- Throws `RangeError` before writing anything when the patch is malformed or
  holds an invalid block id.

```ts
const patch = new VoxelPatchBuilder()
  .push({ x: 0, y: 0, z: 0 }, packVoxel(1, 0))
  .push({ x: 1, y: 0, z: 0 }, VOXEL_ABSENT)
  // block 1 merged with block 2
  .push({ x: 2, y: 0, z: 0 }, packVoxel(1, 0), packVoxel(2, 0));

world.patchVoxels("Ground", patch.toPatch());
```

`voxelPatchWrites(patch)` iterates a patch as `{ position, packed, partner }`,
for example to read a received command.

#### `clear(chunkSize?: number): void`

Removes every voxel layer, object layer and template. Emits nothing.
`chunkSize` becomes the size of the emptied world; it keeps its own by default.

## Applying commands

#### `applyCommand(command: VoxelWorldContentCommand, logger?: VoxelLogger): VoxelWorldContentCommand | null`

Replays a command, for example one received from a peer, without emitting it.
On a document, use [`document.applyCommand()`](../core/VoxelDocument.md) instead.

Returns the command as this world applied it, or `null` when nothing changed: a
`"layer-moved"` index comes back clamped, a `"cloned"` name unique, and
`"voxels-patched"` keeps only the cells that changed. A voxel command for an
unknown layer returns `null` and logs a warning on `logger`. An unknown action
throws.

#### `silently<T>(fn: () => T): T`

Runs `fn` with the `"command"` event muted. Use it for changes peers already
have. Nests.

## Recorders

A recorder receives the cells changed by each emitted voxel write, read before
the write. An undo history builds the inverse of each command from them.

```ts
interface VoxelEditRecorder {
  record(changes: VoxelCellChange[]): void;
}

interface VoxelCellChange {
  layerId: string;
  position: VoxelCoord;
  before: PackedVoxel; // VOXEL_ABSENT when the cell was empty
  after: PackedVoxel; // VOXEL_ABSENT when the cell was cleared
  beforePartner: PackedVoxel; // VOXEL_ABSENT unless merged before
  afterPartner: PackedVoxel; // VOXEL_ABSENT unless merged after
}
```

#### `addRecorder(recorder: VoxelEditRecorder, options?: { includeUnrecorded?: boolean }): void`

#### `removeRecorder(recorder: VoxelEditRecorder): boolean`

`removeRecorder()` returns `false` when the recorder was not added.

#### `unrecorded<T>(fn: () => T): T`

Runs `fn`; its writes reach only recorders added with `includeUnrecorded`.

## Voxel objects

Object layers hold placed objects such as spawn points and trigger zones. They
live in `world.objectLayers`, keyed by name, and are saved with the world.
Object coordinates may be fractional.

```ts
world.objectLayers.add("Spawns");
world.objectLayers.addObject("Spawns", {
  id: "player",
  name: "Player",
  x: 4,
  y: 1,
  z: 4,
  visible: true
});
```

```ts
interface VoxelObjectJSON {
  id: string; // unique within its layer
  name: string;
  type?: string;
  x: number;
  y: number;
  z: number;
  width?: number;
  height?: number;
  rotation?: number;
  visible: boolean;
  color?: string;
  locked?: boolean;
  anchor?: boolean; // false; a scene can attach actors to the object
  properties?: Record<string, string | number | boolean>;
}

interface VoxelObjectLayerJSON {
  id: string;
  name: string;
  visible: boolean;
  order: number;
  objects: VoxelObjectJSON[];
}
```

Property values other than strings, numbers and booleans are dropped when the
world is saved.

### VoxelObjectLayers

Every change emits an object layer command on the world's `"command"` event.
The methods returning `boolean` return `false` when the named layer or object
does not exist.

| Member | Description |
| --- | --- |
| `size` | Number of object layers. |
| `toArray()` | Layers in insertion order. |
| `get(name)` | A layer, or `undefined`. |
| `findObject(layerName, objectId)` | An object, or `undefined`. |
| `add(name)` | Adds a visible layer and returns it. |
| `remove(name)` | Removes a layer and its objects. |
| `update(name, { visible })` | Shows or hides a layer. |
| `addObject(layerName, object)` | Adds an object. |
| `removeObject(layerName, objectId)` | Removes an object. |
| `updateObject(layerName, objectId, patch)` | Merges `patch` into an object. |
| `moveObject(fromLayerName, objectId, toLayerName)` | Moves an object to another layer. `false` when both names are the same layer. |

Use `moveObject()` rather than `removeObject()` followed by `addObject()`: it
emits one command, so two peers moving the same object at once cannot duplicate
it.

### VoxelFootprint

The whole-cell area an object covers on the ground, `width` along x and
`height` along z.

```ts
const footprint = VoxelFootprint.fromObject(object);

footprint.equals(new VoxelFootprint(2, 1));
```

| Member | Description |
| --- | --- |
| `new VoxelFootprint(width, height)` | Each extent is rounded to a whole cell, at least `1`. |
| `VoxelFootprint.fromObject(object)` | The footprint of an object; a missing `width` or `height` counts as `1`. |
| `VoxelFootprint.Unit` | A 1×1 footprint. |
| `VoxelFootprint.normalizeExtent(value)` | Rounds to a whole cell; zero, negative and invalid values give `1`. |
| `width`, `height` | Read-only. |
| `equals(other)` | Compares by value. |
| `toJSON()` | `{ width, height }`, ready to spread into an object or a patch. |
