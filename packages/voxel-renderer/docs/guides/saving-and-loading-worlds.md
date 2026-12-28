# Saving and loading worlds

## Saving

`document.save()` returns plain JSON with the layers, objects, templates and
blockset definitions.

```ts
localStorage.setItem(
  "map",
  JSON.stringify(document.save())
);
```

Blocks, material groups and blend groups are not saved. Define them in code, or
save them with a `BlocksetDocument`, see
[sync and undo](./sync-and-undo.md#shared-blocksets).

## Loading

Fetch the atlases first, then load through the view:

```ts
import {
  VoxelDocument,
  VoxelView,
  loadBlocksets,
  parseVoxelWorld
} from "@jolly-pixel/voxel.renderer";

const snapshot = parseVoxelWorld(
  JSON.parse(localStorage.getItem("map")!)
);

const document = new VoxelDocument({ blocks });
const view = new VoxelView(document, {
  blocksets: await loadBlocksets(snapshot.blocksets)
});

view.load(snapshot);
```

- `parseVoxelWorld()` throws `InvalidVoxelWorldError` on malformed data, or on a
  `version` other than the current one.
- `load()` replaces the world. Blocks stay as they are, and a voxel whose block is
  unknown is not drawn until the block is defined.
- The document takes the chunk size of the snapshot. Call `world.rechunk()` to
  change it afterwards.

When the view already has some of the atlases, fetch only the others:

```ts
const missing = snapshot.blocksets.filter(
  (definition) => !view.atlases.get(definition.id)
);

view.load(snapshot, {
  blocksets: await loadBlocksets(missing)
});
```

## Bytes

`encodeVoxelWorld(snapshot)` returns UTF-8 JSON bytes, and
`decodeVoxelWorld(bytes)` parses and validates them.
