// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  BlockShapeRegistry,
  buildShapeGeometry,
  computeOcclusionMask,
  Ramp,
  Stair
} from "../../../../src/document/blocks/shape/index.ts";
import { defineFace } from "../../../../src/document/blocks/face/index.ts";
import {
  FACE,
  FACE_NORMALS,
  type Vec3
} from "../../../../src/document/geometry/faceDirection.ts";
import {
  VoxelTransform,
  VOXEL_TRANSFORM_MASK
} from "../../../../src/document/geometry/VoxelTransform.ts";
import { rotateVertex } from "../../../../src/document/geometry/rotation.ts";

function readVectors(
  components: Float32Array
): THREE.Vector3[] {
  return Array.from(
    { length: components.length / 3 },
    (_, index) => new THREE.Vector3().fromArray(components, index * 3)
  );
}

function vertexKeys(
  vertices: Iterable<readonly number[]>
): string[] {
  return Array.from(
    vertices,
    (vertex) => vertex.map((value) => (value + 0).toFixed(4)).join(",")
  ).sort();
}

describe("buildShapeGeometry", () => {
  it("writes every polygon of every default shape once, in contiguous slot ranges", () => {
    for (const shape of BlockShapeRegistry.createDefault()) {
      const { positions, normals, uvs, indices, ranges } = buildShapeGeometry(shape);
      const definitions = ranges.flatMap((range) => range.definitions);
      assert.deepEqual(new Set(definitions), new Set(shape.faces), shape.id);
      assert.equal(definitions.length, shape.faces.length, shape.id);
      assert.deepEqual([...positions], definitions.flatMap(({ vertices }) => vertices.flat()), shape.id);
      assert.deepEqual([...uvs], definitions.flatMap((face) => face.uvs.flat()).map(Math.fround), shape.id);
      assert.deepEqual(
        [...normals],
        definitions.flatMap(({ normal, vertices }) => vertices.flatMap(() => normal)).map(Math.fround),
        shape.id
      );
      assert.equal(
        indices.length,
        definitions.reduce((total, { vertices }) => total + ((vertices.length - 2) * 3), 0),
        shape.id
      );
      let start = 0;
      for (const range of ranges) {
        assert.equal(range.start, start, shape.id);
        assert.ok(range.definitions.every(({ face }) => face === range.face), shape.id);
        start += range.count;
      }
      assert.equal(start, positions.length / 3, shape.id);
    }
  });

  it("returns empty buffers for a shape without faces", () => {
    const geometry = buildShapeGeometry({
      id: "empty",
      collisionHint: "none",
      faces: [],
      occludes: () => false
    });
    assert.deepEqual([geometry.positions.length, geometry.indices.length], [0, 0]);
    assert.deepEqual(geometry.ranges, []);
  });

  it("moves the vertices with the transform and keeps every triangle facing its normal", () => {
    for (const shape of [new Ramp(), new Stair()]) {
      for (let packed = 0; packed <= VOXEL_TRANSFORM_MASK; packed++) {
        const transform = VoxelTransform.fromPacked(packed);
        const { positions, normals, indices } = buildShapeGeometry(shape, transform);
        const label = `${shape.id} transform ${packed}`;
        const points = readVectors(positions);
        const directions = readVectors(normals);
        assert.deepEqual(
          vertexKeys(points.map((point) => point.toArray())),
          vertexKeys(shape.faces.flatMap(
            ({ vertices }) => vertices.map((vertex) => rotateVertex(vertex, transform))
          )),
          label
        );
        for (let index = 0; index < indices.length; index += 3) {
          const [a, b, c] = Array.from(indices.subarray(index, index + 3), (vertex) => points[vertex]);
          const facing = directions[indices[index]].dot(b.clone().sub(a).cross(c.clone().sub(a)));
          assert.ok(facing > 0, `${label} triangle ${index / 3}`);
        }
      }
    }
  });
});

describe("computeOcclusionMask", () => {
  it("sets the bit of a face whose polygons cover its boundary square", () => {
    const { PosX, PosY, NegY, NegZ } = FACE;
    const lowerHalf: Vec3[] = [[1, 0, 0], [1, 0.5, 0], [1, 0.5, 1], [1, 0, 1]];
    const upperHalf: Vec3[] = [[1, 0.5, 0], [1, 1, 0], [1, 1, 1], [1, 0.5, 1]];
    const cases: [name: string, face: FACE, polygons: Vec3[][], covered: boolean][] = [
      ["no polygon", NegY, [], false],
      ["full quad", NegY, [[[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]]], true],
      ["half quad", PosX, [lowerHalf], false],
      ["two halves", PosX, [lowerHalf, upperHalf], true],
      ["inset quad", PosY, [[[0, 0.5, 0], [0, 0.5, 1], [1, 0.5, 1], [1, 0.5, 0]]], false],
      ["two triangles", NegZ, [
        [[0, 0, 0], [1, 1, 0], [1, 0, 0]],
        [[0, 0, 0], [0, 1, 0], [1, 1, 0]]
      ], true]
    ];
    for (const [name, face, polygons, covered] of cases) {
      const mask = computeOcclusionMask(polygons.map(
        (vertices) => defineFace({ face, normal: FACE_NORMALS[face], vertices })
      ));
      assert.equal(mask, covered ? 1 << face : 0, name);
    }
  });
});
