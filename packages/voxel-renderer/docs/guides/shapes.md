# Shapes

A block names its shape with `shapeId`.

## Built-in shapes

![Available block shapes](../images/shapes.jpg)

- Cube: `cube`
- Slabs: `slabBottom`, `slabTop`, `slabBeam`, `slabCorner`, `slabNotch`
- Ramps: `ramp`, `rampCornerInner`, `rampCornerOuter`, `rampTip`, `rampValley`
- Stairs: `stair`, `stairCornerInner`, `stairCornerOuter`, `stairCornerPeak`
- Walls: `wall`, `wallCorner`, `wallTee`, `wallCross`
- Poles: `poleY`, `pole`, `poleCorner`, `poleTee`, `poleCross`
- Poles with an arm up: `poleEndUp`, `poleUp`, `poleCornerUp`, `poleTeeUp`,
  `poleCrossUp`
- Poles with arms up and down: `poleEndThrough`, `poleThrough`,
  `poleCornerThrough`, `poleTeeThrough`, `poleCrossThrough`

Turn or mirror a shape when placing it. `flipY` gives ceiling ramps and
upside-down stairs:

```ts
import { VoxelRotation } from "@jolly-pixel/voxel.renderer";

document.world.placeVoxel("Ground", {
  position: { x: 0, y: 3, z: 0 },
  blockId: 4,
  rotation: VoxelRotation.CW90,
  flipY: true
});
```

## Two shapes in one cell

Two shapes that fill a cell together, such as `slabBottom` and `slabTop`, can
share it:

```ts
const part = { blockId: 6, transform: 0 };

if (view.canMergeVoxelPart("Ground", position, part)) {
  document.world.placeVoxel("Ground", {
    position,
    blockId: part.blockId,
    merge: true
  });
}
```

The cell counts as one voxel, and `removeVoxel()` removes both shapes.

## Custom shapes

Extend `BlockShapeBase` and register an instance on the view. This carpet lies
just above the floor of its cell:

```ts
import {
  BlockShapeBase,
  Face,
  VoxelDocument,
  VoxelView,
  defineFace,
  type FaceDefinition
} from "@jolly-pixel/voxel.renderer";

class Carpet extends BlockShapeBase {
  readonly id = "carpet";
  readonly collisionHint = "none";
  readonly faces: readonly FaceDefinition[] = [
    defineFace({
      face: Face.PosY,
      normal: [0, 1, 0],
      vertices: [
        [0, 0.0625, 1],
        [1, 0.0625, 1],
        [1, 0.0625, 0],
        [0, 0.0625, 0]
      ]
    })
  ];
}

const document = new VoxelDocument({
  layers: ["Ground"]
});
const view = new VoxelView(document, {
  shapes: [
    new Carpet()
  ]
});

document.defineBlock({
  id: 10,
  name: "Red carpet",
  shapeId: "carpet",
  defaultTexture: { col: 0, row: 0 }
});
```

- A face has three or four vertices, from `0` to `1` on each axis. `face` is
  the side it belongs to.
- `defineFace()` projects the UVs from the vertices. Pass `uvs` to choose them.
- A face lying on the side of the cell is hidden when a neighbour covers it.
  Pass `cull: null` to always draw it.
- `collisionHint` is `"box"` for the bounding box, `"trimesh"` for the faces, or
  `"none"`.
- Faces on the same side must not overlap. Their areas add up to decide whether
  the shape hides its neighbour.
