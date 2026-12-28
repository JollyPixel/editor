# Blocks and textures

A blockset is an atlas image cut into square tiles. Blocks pick their tiles
from it by column and row.

```ts
import { VoxelDocument, VoxelView, loadBlocksets } from "@jolly-pixel/voxel.renderer";

const document = new VoxelDocument({
  layers: ["Ground"],
  blocks: [
    {
      id: 1,
      name: "Grass",
      shapeId: "cube",
      defaultTexture: { col: 2, row: 0 },
      faceTextures: {
        top: { col: 0, row: 0 }
      }
    }
  ]
});
const view = new VoxelView(document, {
  blocksets: await loadBlocksets([
    { id: "terrain", src: "terrain.png", tileSize: 16 }
  ])
});
```

[`BlockDefinition`](../api/BlockDefinition.md) lists every field.

## Tiles

```ts
interface ResolvedTileRef {
  col: number;
  row: number;
  blocksetId?: string; // the first declared blockset
  rotation?: 0 | 1 | 2 | 3; // 0, clockwise quarter turns
  size?: number; // the blockset tileSize, in pixels
}
```

- `[col, row]` works as a short form.
- A cube has six texture slots: `right`, `left`, `top`, `bottom`, `front` and
  `back`.
- Shapes with several faces on one side add suffixed slots. The lower step of a
  `stair` is `top.1`. A missing `top.1` falls back to `top`, then to
  `defaultTexture`.
- A face samples only the part of the tile it covers, so a texture continues
  from a cube to the slab next to it.

`blocksFromTileGrid()` makes one cube per tile of an atlas:

```ts
import { blocksFromTileGrid } from "@jolly-pixel/voxel.renderer";

document.defineBlocks(
  blocksFromTileGrid({ id: "terrain", cols: 8, rows: 4 })
);
```

## Loading atlases

- `loadBlocksets()` fetches the images in parallel. Pass the result to
  `VoxelView`, or to `view.load()`.
- `view.loadBlockset(definition, texture)` adds or replaces one atlas later.
- For `.ktx2` atlases, pass a configured `KTX2Loader` as
  `loadBlocksets(definitions, { loader })`.
- A blockset declared without a texture hides its faces until one is loaded. A
  blockset that is not declared draws a red tile crossed in white.

A normal atlas gives flat faces relief. It has the layout and size of the
colour atlas, with green pointing up:

```ts
view.loadBlockset(
  { id: "terrain", tileSize: 16 },
  texture,
  { normal: normalTexture }
);
```

## Transparency

`alphaMode` decides what texture alpha does:

- `"opaque"` ignores it.
- `"mask"` cuts out texels below `alphaCutoff`. Use it for leaves and fences.
- `"blend"` keeps partial alpha. Use it for glass and water.

```ts
document.defineBlock({
  id: 2,
  name: "Leaves",
  shapeId: "cube",
  defaultTexture: { col: 4, row: 1 },
  alphaMode: "mask",
  alphaCutoff: 0.5,
  cullCoveredFaces: true
});
```

- Mask and blend blocks draw the faces between two neighbours of the same
  block. Set `cullCoveredFaces: true` on dense volumes to remove them.
- Overlapping blended blocks need the
  [transparency pass](./rendering.md#transparency-pass).

## Material groups

A material group gives blocks a finish. A block joins one with `materialGroup`.

```ts
document.defineMaterialGroup({
  id: "lava",
  emissive: "#ff6a00",
  lightLevel: 12
});
document.defineBlock({
  id: 3,
  name: "Lava",
  shapeId: "cube",
  defaultTexture: { col: 5, row: 0 },
  materialGroup: "lava"
});
```

```ts
interface MaterialGroupJSON {
  id: string;
  roughness?: number; // 1, from 0 to 1
  metalness?: number; // 0, from 0 to 1
  emissive?: string; // "#000000"
  emissiveIntensity?: number; // 1, 0 or more
  normalScale?: number; // 1, strength of the normal atlas
  lightLevel?: number; // 0, integer from 0 to 15
  swatch?: string; // label colour for editors, not rendered
}
```

- `lightLevel` lights the surroundings, see
  [block light](./rendering.md#block-light).
- Each group in use adds a draw call per chunk.
- Metal needs a `scene.environment` to reflect.

## Blend groups

Blend groups fade the top and bottom faces of opaque blocks into neighbours of
another group, such as grass into dirt. A block joins one with `blendGroup`.

```ts
document.defineBlendGroup({ id: "grass", width: 12, priority: 1 });
document.defineBlendGroup({ id: "dirt" });
```

```ts
interface BlendGroupJSON {
  id: string;
  width?: number; // 8, from 1 to 64 texels
  pattern?: "noise" | "bayer"; // "noise"
  priority?: number; // 0, integer
  exclude?: string[]; // [], groups it never blends with
}
```

- The higher `priority` reaches into the lower one. Equal priorities reach into
  each other.
- Both blocks must use the same blockset.
