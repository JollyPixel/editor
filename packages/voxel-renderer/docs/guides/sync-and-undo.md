# Sync and undo

Every edit of a [`VoxelDocument`](../api/VoxelDocument.md) is a command, a plain
JSON object. Send commands to peers to keep their documents the same.

```ts
import { isVoxelWorldCommand } from "@jolly-pixel/voxel.renderer";

document.on("command", (command, { origin }) => {
  if (origin === "local" && isVoxelWorldCommand(command)) {
    room.send(command);
  }
});

room.onMessage((command, clientId) => {
  document.applyCommand(command, { origin: "remote", clientId });
});
```

- `origin` is `"local"` for an edit made here, `"remote"` for a peer's command,
  and `"replay"` for a pending command applied or rolled back around a peer's.
- `isVoxelWorldCommand()` keeps layers, voxels, objects, templates and blockset
  definitions. Blocks and groups go through their
  [blockset](#shared-blocksets).
- `applyCommand()` returns `false` when nothing changed.
- `load()` emits `"loaded"` and no command.

## Voxel edits

Every voxel write is a `"voxels-patched"` command. Group writes with
`world.transaction()` to send one command per layer:

```ts
document.world.transaction(() => {
  for (const position of island) {
    document.world.placeVoxel("Ground", { position, blockId: 1 });
  }
});
```

Read the cells of a patch with `voxelPatchWrites()`:

```ts
import {
  isVoxelLayerCommand,
  voxelBlockId,
  voxelPatchWrites
} from "@jolly-pixel/voxel.renderer";

document.on("command", (command) => {
  if (isVoxelLayerCommand(command) && command.action === "voxels-patched") {
    for (const { position, packed } of voxelPatchWrites(command.metadata)) {
      console.log(position, voxelBlockId(packed));
    }
  }
});
```

An emptied cell has `packed` equal to `VOXEL_ABSENT`.

## Undo

A recorder receives the cells each voxel write changed.
`voxelPatchesRestoring()` turns them into the patches that restore them:

```ts
import {
  voxelPatchesRestoring,
  type VoxelCellChange
} from "@jolly-pixel/voxel.renderer";

const steps: VoxelCellChange[][] = [];

document.world.addRecorder({
  record: (changes) => steps.push(changes)
});

function undo(): void {
  const changes = steps.pop() ?? [];

  document.world.unrecorded(() => {
    for (const [layerId, patch] of voxelPatchesRestoring(changes, "before")) {
      document.applyCommand({
        action: "voxels-patched",
        layerId,
        metadata: patch
      });
    }
  });
}
```

- Pass `"after"` to redo.
- Writes made inside `world.unrecorded()` reach no recorder.

## Shared blocksets

A `BlocksetDocument` holds the blocks and groups of one blockset, so several
worlds can share them. It has the block and group methods of `VoxelDocument`,
and its own `"command"` event to sync.

```ts
import {
  BlocksetDocument,
  BlocksetLink,
  BlocksetSlot
} from "@jolly-pixel/voxel.renderer";

const blockset = new BlocksetDocument({
  tileSize: 16,
  blocks: [
    { id: 1, name: "Grass", shapeId: "cube", defaultTexture: { col: 0, row: 0 } }
  ]
});

const slot = new BlocksetSlot({ id: "terrain", slot: 2 });
const link = new BlocksetLink({ document, blockset, slot });

document.world.placeVoxel("Ground", {
  position: { x: 0, y: 0, z: 0 },
  blockId: slot.composeBlockId(1)
});
```

- The link copies the blocks into the document and follows every later change.
- Blocks are numbered from `1` in each blockset. The slot, from `0` to `127`,
  keeps them apart in the world. Use the `slot` of the world's blockset
  definition.
- Group ids become `"<blocksetId>/<groupId>"` in the document.
- Save the blockset with `blockset.toJSON()` and restore it with
  `blockset.load()`.
- `link.dispose()` removes its blocks and groups from the document.
