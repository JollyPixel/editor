// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FACE,
  FACES,
  FACE_NORMALS,
  FACE_OPPOSITE,
  type Vec3
} from "../../../src/document/geometry/faceDirection.ts";
import {
  VoxelTransform,
  VOXEL_TRANSFORM_MASK,
  type VoxelTransformOptions
} from "../../../src/document/geometry/index.ts";
import {
  rotateFace,
  rotateNormal,
  rotateVertex,
  transformFace
} from "../../../src/document/geometry/rotation.ts";

type RotationCase = [name: string, options: VoxelTransformOptions, input: Vec3, expected: Vec3];

function assertVecApprox(
  actual: readonly number[],
  expected: readonly number[],
  message: string
): void {
  assert.equal(actual.length, expected.length, message);
  assert.ok(
    actual.every((value, i) => Math.abs(value - expected[i]) < 1e-10),
    `${message}: ${actual} != ${expected}`
  );
}

describe("face tables", () => {
  it("number the faces 0 to 5 and pair each with the one whose normal it negates", () => {
    assert.deepEqual(Object.values(FACE), [...FACES]);
    assert.deepEqual([...FACES], [0, 1, 2, 3, 4, 5]);
    assert.deepEqual(
      [FACE.PosX, FACE.PosY, FACE.PosZ].map((face) => FACE_NORMALS[face]),
      [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
    );
    for (const face of FACES) {
      assert.equal(FACE_OPPOSITE[FACE_OPPOSITE[face]], face);
      assert.deepEqual(
        FACE_NORMALS[FACE_OPPOSITE[face]],
        FACE_NORMALS[face].map((component) => -component || 0)
      );
    }
  });
});

describe("rotateVertex", () => {
  it("turns and mirrors a vertex around the block center", () => {
    const cases: RotationCase[] = [
      ["identity", {}, [0.3, 0.7, 0.2], [0.3, 0.7, 0.2]],
      ["rot=1, +X corner", { rotation: 1 }, [1, 0, 0], [0, 0, 0]],
      ["rot=1, origin", { rotation: 1 }, [0, 0, 0], [0, 0, 1]],
      ["rot=1, +Z corner", { rotation: 1 }, [0, 0, 1], [1, 0, 1]],
      ["rot=1, far corner", { rotation: 1 }, [1, 0, 1], [1, 0, 0]],
      ["rot=2, +X corner", { rotation: 2 }, [1, 0, 0], [0, 0, 1]],
      ["rot=2, origin", { rotation: 2 }, [0, 0, 0], [1, 0, 1]],
      ["flipX", { flipX: true }, [1, 0, 0], [0, 0, 0]],
      ["flipZ", { flipZ: true }, [0, 0, 0.2], [0, 0, 0.8]],
      ["flipY", { flipY: true }, [0.3, 0.7, 0.2], [0.3, 0.3, 0.2]],
      ["flipY after rot=1", { rotation: 1, flipY: true }, [0, 0, 0], [0, 1, 1]],
      ["rot=3 with both flips", { rotation: 3, flipX: true, flipZ: true }, [0.3, 0.7, 0.2], [0.2, 0.7, 0.7]]
    ];
    for (const [name, options, vertex, expected] of cases) {
      assertVecApprox(rotateVertex(vertex, new VoxelTransform(options)), expected, name);
    }
  });
});

describe("rotateNormal", () => {
  it("turns and mirrors a direction", () => {
    const cases: RotationCase[] = [
      ["identity", {}, [1, 0, 0], [1, 0, 0]],
      ["rot=1, +X", { rotation: 1 }, [1, 0, 0], [0, 0, -1]],
      ["rot=1, +Z", { rotation: 1 }, [0, 0, 1], [1, 0, 0]],
      ["rot=2, +X", { rotation: 2 }, [1, 0, 0], [-1, 0, 0]],
      ["rot=3, +X", { rotation: 3 }, [1, 0, 0], [0, 0, 1]],
      ["flipX", { flipX: true }, [0.5, 0, 0.5], [-0.5, 0, 0.5]],
      ["flipZ", { flipZ: true }, [0, 0, 1], [0, 0, -1]],
      ["flipY", { flipY: true }, [0.5, 0.7, 0.4], [0.5, -0.7, 0.4]],
      ["y without flipY", { rotation: 2, flipX: true, flipZ: true }, [0, 0.7, 0], [0, 0.7, 0]]
    ];
    for (const [name, options, normal, expected] of cases) {
      assertVecApprox(rotateNormal(normal, new VoxelTransform(options)), expected, name);
    }
  });

  it("agrees with transformFace on every face under every transform", () => {
    for (let packed = 0; packed <= VOXEL_TRANSFORM_MASK; packed++) {
      const transform = VoxelTransform.fromPacked(packed);
      for (const face of FACES) {
        assertVecApprox(
          rotateNormal([...FACE_NORMALS[face]], transform),
          FACE_NORMALS[transformFace(face, transform)],
          `face ${face} transform ${packed}`
        );
      }
    }
    assert.deepEqual(FACES.map((face) => rotateFace(face, 4)), [...FACES], "rotation wraps");
  });
});
