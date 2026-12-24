// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  defineFace,
  isBoundaryFace
} from "../../../../src/document/blocks/face/index.ts";
import {
  FACE,
  FACE_NORMALS,
  type Vec2,
  type Vec3
} from "../../../../src/document/geometry/faceDirection.ts";

describe("defineFace", () => {
  it("culls a face lying on its own boundary plane, even a partial one", () => {
    const cases: [name: string, face: FACE, vertices: Vec3[], boundary: boolean][] = [
      ["full quad", FACE.PosY, [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], true],
      ["partial quad", FACE.PosX, [[1, 0, 0], [1, 0.5, 0], [1, 0.5, 1], [1, 0, 1]], true],
      ["negative side", FACE.NegZ, [[1, 0, 0], [0, 0, 0], [0, 0.5, 0]], true],
      ["inset negative side", FACE.NegZ, [[1, 0, 0.5], [0, 0, 0.5], [0, 0.5, 0.5]], false],
      ["slab top", FACE.PosY, [[0, 0.5, 0], [0, 0.5, 1], [1, 0.5, 1], [1, 0.5, 0]], false],
      ["ramp slope", FACE.PosY, [[0, 0, 0], [0, 1, 1], [1, 1, 1], [1, 0, 0]], false]
    ];
    for (const [name, face, vertices, boundary] of cases) {
      const descriptor = { face, normal: FACE_NORMALS[face], vertices };
      assert.equal(isBoundaryFace(descriptor), boundary, name);
      assert.equal(defineFace(descriptor).cull, boundary ? face : null, name);
      assert.equal(defineFace({ ...descriptor, cull: null }).cull, null, name);
      assert.equal(defineFace({ ...descriptor, cull: FACE.PosX }).cull, FACE.PosX, name);
    }
  });

  it("derives the uvs and the span from the vertices unless the uvs are authored", () => {
    const slope = {
      face: FACE.PosY,
      normal: [0, Math.SQRT1_2, -Math.SQRT1_2] as Vec3,
      vertices: [[0, 0, 0], [0, 1, 1], [1, 1, 1]] as Vec3[]
    };
    const uvs: Vec2[] = [[0, 0], [0.5, 0], [0.5, 0.5]];
    const derived = defineFace(slope);
    assert.deepEqual(derived.uvs, [[1, 0], [1, 1], [0, 1]]);
    assert.notDeepEqual(derived.span, { u: 1, v: 1 });
    assert.equal(derived.slot, null);
    const authored = defineFace({ ...slope, uvs, slot: "top" });
    assert.deepEqual(authored.uvs, uvs);
    assert.deepEqual(authored.span, { u: 1, v: 1 });
    assert.equal(authored.slot, "top");
  });
});
