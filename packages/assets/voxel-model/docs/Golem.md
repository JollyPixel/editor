# Golem

`@jolly-pixel/asset.voxel-model/golem` lets a golem open `voxelmodel` assets. Its `GOLEM_KINDS` export is what `@jolly-pixel/golem` imports for the kind when the studio lists this package; `golem.open(assetId, "voxelmodel")` then returns the class below. Importing the entry adds the kind to the `GolemAssets` interface of `@jolly-pixel/golem.kit`, which types that call.

An agent reaches the same edits through the MCP server: `asset_open` answers the guide in `src/golem/guide.md` and the intents below with their input schema, and `asset_intent` runs one.

## Intents

- `addMaterials`, `addBlocks` and `resizeBlocks`: each runs the method of the same name with its input and answers what the method returns.

## `VoxelModelAsset`

The asset for `voxelmodel`. Commands are the model's `VoxelModelCommand`: nodes (folders and blocks), materials, animation sets and the reference image. Node and material arguments take a name or an id; a name matching nothing, or several entries, throws `UnknownEntryError` with the ids in `error.candidates`.

```ts
const model = await golem.open(assetId, "voxelmodel");
await model.addMaterials({ materials: [{ name: "Steel", surface: { metalness: 1 } }] });
await model.addBlocks({ blocks: [{ name: "Arm", material: "Steel", shape: { type: "cylinder", sides: 8 } }] });
await model.settled();
```

### `tree: ModelTreeReader`

The live node and material trees.

### `read(): VoxelModelSnapshot`

The nodes, materials, animation sets and reference image as the model file stores them. `referenceImage` is `null` when the model has none. The editor draws it behind the model, fixed to the viewport: `height`, `x` and `y` are percentages of the viewport's height, and `x` and `y` move it right and up from the centre.

### `addBlocks({ parent?, blocks }): Promise<AddedBlock[]>`

Adds the `BlockSpec` `blocks` under `parent`, a node name or id, or at the root, and returns `{ id, name, uv, shared }` for each. Each block's UV net goes in the first free space on the model's pixel-art texture, as the editor places a new block. When the nets do not fit, the golem first resizes the texture, doubling its shorter side until they do; existing pixels keep their place. `uv` is the `{ x, y, width, height }` the net covers, to paint through the texture's `pixels`. `shared` is `true` only when the texture reached its largest size and the net overlaps another one. The lock check runs before the resize: a `LockedByPeerError` leaves the texture as it was.

```ts
interface BlockSpec {
  name: string;
  shape?: BlockShapeJSON; // default { type: "box" }
  transform?: Partial<BlockTransformJSON>; // missing fields: position and rotation 0, size and scale 1, pivot at the shape's center of mass
  material?: string; // a material name or id
}
```

### `resizeBlocks({ blocks }): Promise<ResizedBlock[]>`

Sets the `size` of each `{ block, size }`, `block` being a block name or id, and returns `{ id, name, uv }` for each. A block pivoted on its shape's centre of mass stays pivoted on it, so its `position` stays its centre; any other pivot is kept. A pivot within 0.005 of the centre of mass on every axis counts as on it, because models saved before transforms kept three decimals hold pivots rounded to two. Each face of the block's UV net grows or shrinks along the size axes it covers, keeping the pixels per voxel it had, as when a person resizes the block in the editor. A stacked net is left as it is. When the resized net would leave the texture or overlap another block's, it moves to the first free space; with none left it stays where it was. `uv` is the `{ x, y, width, height }` the net covers afterwards. The texture never grows.

```ts
await model.resizeBlocks({ blocks: [{ block: "Arm", size: { x: 1, y: 6, z: 1 } }] });
```

### `addMaterials({ materials }): Promise<AddedEntry[]>`

Adds `materials` at the root of the material tree from `{ name, surface? }`, missing surface fields taking the default, and returns `{ id, name }` for each.

### Locks

Before sending a batch, `apply` reads the peers' locks and throws `LockedByPeerError` when one holds what the batch edits: the transform lock of a block that is moved, transformed or removed, or the field lock of a material field that is renamed, changed or removed with its material. `holdsModelLock` from `@jolly-pixel/asset.voxel-model` decides which lock covers which value. `error.peer` names the peer and `error.target` what it holds. Wait, or ask in the chat.

A node's `locked` flag is something else: a person sets it in the editor to freeze a node and everything under it. `apply` does not check it, so a batch that edits a locked node is applied; read `tree.nodes.isLocked(id)` to respect it.

### Focus

After each batch, the golem's block mark (`block`) moves to the last block the batch touched, as the voxel-model editor shows a person's selection.

## How it works

- `AddBlocksInput`, `AddMaterialsInput` and `ResizeBlocksInput`, with their `BlockSpec`, `MaterialSpec` and `BlockResize`, are the output types of the zod schemas the `addBlocks`, `addMaterials` and `resizeBlocks` intents parse, built from the model's block shape, transform and surface schemas, so the SDK and the intents take the same input.
- A kind whose editor has locks overrides `guard(batch)`, which `apply` calls before applying the batch. `VoxelModelAsset` checks its `peers()`: it asks `holdsModelLock` from `@jolly-pixel/asset.voxel-model` whether a peer's presence locks one of the conflict refs in the batch's `modelFootprint`.
- `VoxelModelAsset.addBlocks` opens the model's texture (`linkedTextureId`) through `studio.open` and lays the nets out with `BlockNet.place`, which also returns the texture size they fit in. It runs `guard` on the new blocks before resizing the texture, so a locked model leaves the texture as it was.
- `VoxelModelAsset.resizeBlocks` sizes each block with `BlockTransform.resized` and fits its net with `BlockNet.resized`, the function the editor calls when a resize is committed, and sends the new net in the same `node-transformed` when it changed, so the "transforms" permission covers it, as it does a reshape. A batch resolves each block against the blocks it already resized, so a later net makes room for the earlier ones.
