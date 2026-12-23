// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BlockShapeRegistry,
  ShapeOccupancy,
  type BlockShapeID
} from "../../../../../src/document/blocks/shape/index.ts";
import {
  VoxelTransform,
  VOXEL_TRANSFORM_MASK
} from "../../../../../src/document/geometry/VoxelTransform.ts";

// CONSTANTS
const kShapes = BlockShapeRegistry.createDefault();
const kIdentity = VoxelTransform.Identity;
const kUpsideDown = new VoxelTransform({ flipY: true });
const kUpsideDownTurned = new VoxelTransform({ rotation: 2, flipY: true });
const kComplements: [shape: BlockShapeID, complement: BlockShapeID, VoxelTransform][] = [
  ["stair", "slabBeam", kUpsideDown],
  ["stairCornerInner", "slabCorner", kUpsideDown],
  ["stairCornerOuter", "slabNotch", kUpsideDown],
  ["rampCornerInner", "rampTip", kIdentity],
  ["rampCornerOuter", "rampValley", kIdentity],
  ["slabBottom", "slabTop", kIdentity],
  ["ramp", "ramp", kUpsideDownTurned],
  ["stairCornerPeak", "stairCornerPeak", kUpsideDownTurned]
];

function resolveOccupancy(
  id: BlockShapeID,
  transform = kIdentity
): ShapeOccupancy {
  const shape = kShapes.get(id);
  assert.ok(shape);

  return ShapeOccupancy.fromShape(shape, transform);
}

describe("ShapeOccupancy", () => {
  for (const [shape, complement, transform] of kComplements) {
    it(`pairs ${shape} with ${complement}, both ways, under every shared transform`, () => {
      for (let packed = 0; packed <= VOXEL_TRANSFORM_MASK; packed++) {
        const shared = VoxelTransform.fromPacked(packed);
        const first = resolveOccupancy(shape, shared);
        const second = resolveOccupancy(complement, transform.followedBy(shared));
        assert.ok(first.complements(second), `transform ${packed}`);
        assert.ok(second.complements(first), `transform ${packed}, swapped`);
      }
    });
  }

  it("rejects pairs that overlap or leave part of the cell empty", () => {
    const rejected: [BlockShapeID, BlockShapeID, VoxelTransform?][] = [
      ["slabBottom", "slabBottom"],
      ["ramp", "ramp"],
      ["slabBottom", "slabTop", kUpsideDown],
      ["pole", "slabBottom"],
      ["ramp", "slabTop"],
      ...Array.from(kShapes.ids(), (id): [BlockShapeID, BlockShapeID] => ["cube", id])
    ];
    for (const [shape, other, transform] of rejected) {
      assert.equal(
        resolveOccupancy(shape).complements(resolveOccupancy(other, transform)),
        false,
        `${shape} with ${other}`
      );
    }
  });

  it("memoizes one occupancy per shape and transform", () => {
    assert.equal(resolveOccupancy("ramp", kUpsideDown), resolveOccupancy("ramp", kUpsideDown));
    assert.notEqual(resolveOccupancy("ramp", kUpsideDown), resolveOccupancy("ramp"));
  });
});
