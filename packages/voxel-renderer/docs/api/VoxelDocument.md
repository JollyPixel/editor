# VoxelDocument

The data of a voxel world: layers, blocks and blockset definitions. It creates
no Three.js object and runs in Node.js. Draw it with a
[`VoxelView`](./VoxelView.md).

```ts
import { VoxelDocument } from "@jolly-pixel/voxel.renderer";

const document = new VoxelDocument({
  layers: ["Ground"],
  blocks: [
    { id: 1, name: "Grass", shapeId: "cube", defaultTexture: { col: 0, row: 0 } }
  ]
});

document.world.placeVoxel("Ground", {
  position: { x: 0, y: 0, z: 0 },
  blockId: 1
});
```

## Options

```ts
interface VoxelDocumentOptions {
  chunkSize?: number; // 16, a power of two up to 1024
  layers?: string[]; // [], the last one ends up on top
  blocks?: BlockDefinition[]; // []
  blocksets?: Iterable<BlocksetDefinition>; // []
  materialGroups?: Iterable<MaterialGroupJSON>; // []
  blendGroups?: Iterable<BlendGroupJSON>; // []
  logger?: VoxelLogger; // no-op
  onCommand?: VoxelCommandListener;
}
```

An invalid `chunkSize` throws a `RangeError`. Invalid groups are skipped.

## Properties

```ts
readonly world: VoxelWorld;
readonly blocks: BlockRegistry;
readonly blocksets: BlocksetList;
readonly materialGroups: MaterialGroupList;
readonly blendGroups: BlendGroupList;
readonly chunkSize: number;
```

- Edit layers and voxels through [`world`](./VoxelWorld.md).
- Read the four lists with `get(id)` and `has(id)`. Change them with the methods
  below, since direct changes emit no command.

## Events

```ts
type VoxelDocumentEvents = {
  command: (command: VoxelCommand, context: VoxelCommandContext) => void;
  loaded: () => void;
};
```

`command` runs after every edit, see [sync and undo](../guides/sync-and-undo.md).
`loaded` runs after `load()`.

## Blocks and groups

```ts
defineBlock(def: BlockDefinition): boolean;
defineBlocks(defs: Iterable<BlockDefinition>): void;
removeBlock(blockId: number): boolean;
moveBlock(blockId: number, toIndex: number): boolean;
defineMaterialGroup(group: MaterialGroupJSON): boolean;
removeMaterialGroup(groupId: string): boolean;
defineBlendGroup(group: BlendGroupJSON): boolean;
removeBlendGroup(groupId: string): boolean;
addBlockset(blockset: BlocksetDefinition): boolean;
removeBlockset(blocksetId: string): boolean;
```

- Each returns `false` when nothing changed.
- Defining an id again replaces it.
- `removeBlock()` leaves the voxels of the block in place, undrawn. Call
  `world.removeBlocks([blockId])` to delete them.

## Methods

### `blockAt(position): ResolvedBlockDefinition | undefined`

The block of the visible voxel at `position`, or `undefined` for air. Do not
change the result.

### `blockPropertiesAt(position): BlockProperties | undefined`

A copy of that block's [custom properties](./BlockDefinition.md#custom-properties).

### `applyCommand(command, options?): boolean`

Applies a command, for example one received from a peer, and emits it with
`options.origin` (`"local"` by default) and `options.clientId`.

### `save(): VoxelWorldJSON`

The world and its blockset definitions as JSON. Blocks and groups are not in it,
see [saving and loading](../guides/saving-and-loading-worlds.md).

### `load(data: VoxelWorldJSON, options?): void`

Replaces the world and its blocksets. With a view, call
[`view.load()`](./VoxelView.md#methods) instead, which also takes
the atlases. `options.mergeLayers: true` collapses every layer into one.

### `dispose(): void`

Clears the blocksets and removes every listener.
