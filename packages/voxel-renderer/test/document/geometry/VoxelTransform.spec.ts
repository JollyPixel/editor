// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  VoxelTransform,
  VOXEL_TRANSFORM_MASK,
  type VoxelTransformOptions
} from "../../../src/document/geometry/index.ts";
import { rotateVertex } from "../../../src/document/geometry/rotation.ts";
import type { Vec3 } from "../../../src/document/geometry/faceDirection.ts";

function readFields(
  { rotation, flipX, flipZ, flipY }: VoxelTransform
): Required<VoxelTransformOptions> {
  return { rotation, flipX, flipZ, flipY };
}

describe("VoxelTransform", () => {
  it("packs rotation in bits 0-1, then flipX, flipZ and flipY", () => {
    const cases: [options: VoxelTransformOptions, packed: number][] = [
      [{}, 0],
      [{ rotation: 1 }, 0b001],
      [{ rotation: 2 }, 0b010],
      [{ rotation: 3 }, 0b011],
      [{ flipX: true }, 0b100],
      [{ flipZ: true }, 0b1000],
      [{ flipY: true }, 0b10000],
      [{ rotation: 3, flipX: true, flipZ: true, flipY: true }, 0b11111],
      [{ rotation: 4 }, 0],
      [{ rotation: 7 }, 0b011],
      [{ rotation: -1 }, 0b011]
    ];
    for (const [options, packed] of cases) {
      const transform = new VoxelTransform(options);
      const expected = {
        rotation: packed & 0b11,
        flipX: false,
        flipZ: false,
        flipY: false,
        ...options.rotation === undefined ? options : { ...options, rotation: packed & 0b11 }
      };
      const label = JSON.stringify(options);
      assert.equal(transform.packed, packed, label);
      assert.equal(transform.toJSON(), packed, label);
      assert.equal(VoxelTransform.pack(options), packed, label);
      assert.deepEqual(readFields(transform), expected, label);
      assert.deepEqual(readFields(VoxelTransform.fromPacked(packed)), expected, label);
      assert.ok(Object.isFrozen(transform));
    }
    assert.equal(new VoxelTransform().packed, 0);
    assert.equal(VoxelTransform.pack(), 0);
  });

  it("interns unpacked instances and ignores the bits above the mask", () => {
    assert.equal(VoxelTransform.fromPacked(0), VoxelTransform.Identity);
    assert.equal(
      VoxelTransform.fromPacked(0b10101 | ~VOXEL_TRANSFORM_MASK),
      VoxelTransform.fromPacked(0b10101)
    );
  });

  it("equals any transform with the same packed value", () => {
    const built = new VoxelTransform({ rotation: 1, flipZ: true });
    assert.ok(built.equals(VoxelTransform.fromPacked(0b1001)));
    assert.equal(built.equals(new VoxelTransform({ rotation: 1 })), false);
  });

  it("followedBy moves every vertex like applying both transforms in turn", () => {
    const vertices: Vec3[] = [[0, 0, 0], [1, 0, 0.25], [0.5, 1, 1], [0.75, 0.25, 0]];
    for (let inner = 0; inner <= VOXEL_TRANSFORM_MASK; inner++) {
      for (let outer = 0; outer <= VOXEL_TRANSFORM_MASK; outer++) {
        const a = VoxelTransform.fromPacked(inner);
        const b = VoxelTransform.fromPacked(outer);
        assert.deepEqual(
          vertices.map((vertex) => rotateVertex(vertex, a.followedBy(b))),
          vertices.map((vertex) => rotateVertex(rotateVertex(vertex, a), b)),
          `${inner} then ${outer}`
        );
      }
    }
  });

  it("transformOffset moves a cell offset like the transform moves the cell center", () => {
    for (let packed = 0; packed <= VOXEL_TRANSFORM_MASK; packed++) {
      const transform = VoxelTransform.fromPacked(packed);
      const moved = transform.transformOffset({ x: 2, y: 1, z: -3 });
      assert.deepEqual(
        [moved.x + 0, moved.y + 0, moved.z + 0],
        rotateVertex([2.5, 1.5, -2.5], transform).map((value) => value - 0.5),
        String(packed)
      );
    }
  });
});
