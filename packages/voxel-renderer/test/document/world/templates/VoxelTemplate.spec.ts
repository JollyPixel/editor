// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  packVoxel,
  VOXEL_ABSENT,
  VoxelTemplate,
  type VoxelTemplateOptions
} from "../../../../src/document/world/index.ts";
import { VoxelTransform, VOXEL_TRANSFORM_MASK } from "../../../../src/document/geometry/index.ts";

// CONSTANTS
const kPosition = { x: 10, y: 2, z: -4 };
const kStone = packVoxel(1, 0);
const kCells = [
  [0, 0, 0],
  [1, 0, 0],
  [2, 0, 0],
  [0, 1, 0],
  [0, 0, 1]
];

function makeTemplate(
  options: Partial<VoxelTemplateOptions> = {}
): VoxelTemplate {
  return new VoxelTemplate({
    id: "l",
    name: "L",
    positions: kCells.flat(),
    voxels: kCells.map(() => kStone),
    ...options
  });
}

function placedBounds(
  template: VoxelTemplate,
  transform: VoxelTransform
) {
  const cells = [...template.placedVoxels(kPosition, transform)];
  const [x, y, z] = [0, 1, 2].map((axis) => {
    const values = cells.map((cell) => cell[axis]);
    const min = Math.min(...values);

    return { min, size: Math.max(...values) - min + 1 };
  });

  return {
    min: { x: x.min, y: y.min, z: z.min },
    size: { x: x.size, y: y.size, z: z.size }
  };
}

describe("VoxelTemplate", () => {
  it("refuses coordinates or partners that do not match its voxels", () => {
    assert.throws(() => makeTemplate({ voxels: [kStone] }), /15 coordinates for 1 voxels/);
    assert.throws(() => makeTemplate({ partners: [kStone] }), /1 partners for 5 voxels/);
  });

  it("bounds exactly its placed voxels for every transform, and inverts them", () => {
    assert.deepEqual(makeTemplate().placedBounds(kPosition), {
      min: { x: 9, y: 2, z: -5 },
      size: { x: 3, y: 2, z: 2 }
    });
    for (const pivot of [undefined, { x: 2, y: 1, z: 1 }]) {
      const template = makeTemplate({ pivot });
      for (let packed = 0; packed <= VOXEL_TRANSFORM_MASK; packed++) {
        const transform = VoxelTransform.fromPacked(packed);
        const bounds = template.placedBounds(kPosition, transform);
        assert.deepEqual(bounds, placedBounds(template, transform), `transform ${packed}`);
        assert.deepEqual(
          template.placementPositionFromMinCorner(bounds.min, transform),
          kPosition,
          `transform ${packed}`
        );
      }
    }
  });

  it("compares its cells and pivot, whatever their order or the id", () => {
    const template = makeTemplate();
    const others: [name: string, options: Partial<VoxelTemplateOptions>, same: boolean][] = [
      ["reordered", { id: "copy", positions: kCells.toReversed().flat() }, true],
      ["turned", { voxels: kCells.map((_, i) => packVoxel(1, i === 0 ? 1 : 0)) }, false],
      ["merged", { partners: kCells.map((_, i) => (i === 0 ? packVoxel(2, 0) : VOXEL_ABSENT)) }, false],
      ["moved pivot", { pivot: { x: 0, y: 0, z: 0 } }, false],
      ["another cell", { positions: [...kCells.slice(0, 4), [1, 0, 1]].flat() }, false]
    ];
    for (const [name, options, same] of others) {
      assert.equal(template.sameVoxels(makeTemplate(options)), same, name);
    }
  });
});
