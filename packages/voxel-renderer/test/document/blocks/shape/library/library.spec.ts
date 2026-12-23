// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  Cube,
  Pole,
  PoleY,
  Slab,
  Wall
} from "../../../../../src/document/blocks/shape/library/index.ts";
import { FACE, FACES } from "../../../../../src/document/geometry/faceDirection.ts";
import type { FaceDefinition } from "../../../../../src/document/blocks/face/index.ts";
import {
  type BlockCollisionHint,
  type BlockShape,
  BlockShapeRegistry
} from "../../../../../src/document/blocks/shape/index.ts";

// CONSTANTS
const { PosX, PosY, NegY, PosZ, NegZ } = FACE;
const kShapes = [...BlockShapeRegistry.createDefault()];
const kCases: [
  id: string,
  hint: BlockCollisionHint,
  faces: number,
  cullable: number,
  occludes: readonly FACE[],
  volume: number
][] = [
  ["cube", "box", 6, 6, FACES, 1],
  ["slabBottom", "box", 6, 5, [NegY], 1 / 2],
  ["slabTop", "box", 6, 5, [PosY], 1 / 2],
  ["slabBeam", "box", 6, 4, [], 1 / 4],
  ["slabCorner", "box", 6, 3, [], 1 / 8],
  ["slabNotch", "trimesh", 10, 6, [], 3 / 8],
  ["wall", "box", 6, 4, [], 1 / 4],
  ["wallCorner", "trimesh", 10, 6, [], 1 / 4],
  ["wallTee", "trimesh", 12, 7, [], 11 / 32],
  ["wallCross", "trimesh", 18, 10, [], 7 / 16],
  ["poleY", "box", 6, 2, [], 1 / 16],
  ["pole", "box", 6, 2, [], 1 / 16],
  ["poleCorner", "trimesh", 10, 2, [], 1 / 16],
  ["poleTee", "trimesh", 12, 3, [], 11 / 128],
  ["poleCross", "trimesh", 18, 4, [], 7 / 64],
  ["poleEndUp", "trimesh", 10, 2, [], 1 / 16],
  ["poleUp", "trimesh", 12, 3, [], 11 / 128],
  ["poleCornerUp", "trimesh", 15, 3, [], 11 / 128],
  ["poleTeeUp", "trimesh", 18, 4, [], 7 / 64],
  ["poleCrossUp", "trimesh", 24, 5, [], 17 / 128],
  ["poleEndThrough", "trimesh", 14, 3, [], 11 / 128],
  ["poleThrough", "trimesh", 18, 4, [], 7 / 64],
  ["poleCornerThrough", "trimesh", 20, 4, [], 7 / 64],
  ["poleTeeThrough", "trimesh", 24, 5, [], 17 / 128],
  ["poleCrossThrough", "trimesh", 30, 6, [], 5 / 32],
  ["ramp", "trimesh", 5, 4, [NegY, PosZ], 1 / 2],
  ["rampCornerInner", "trimesh", 7, 6, [PosX, NegY, PosZ], 5 / 6],
  ["rampCornerOuter", "trimesh", 5, 3, [NegY], 1 / 3],
  ["rampTip", "trimesh", 4, 3, [], 1 / 6],
  ["rampValley", "trimesh", 7, 5, [PosX, PosY, NegZ], 2 / 3],
  ["stair", "trimesh", 10, 8, [NegY, PosZ], 3 / 4],
  ["stairCornerInner", "trimesh", 12, 9, [PosX, NegY, PosZ], 7 / 8],
  ["stairCornerOuter", "trimesh", 13, 8, [NegY], 5 / 8],
  ["stairCornerPeak", "trimesh", 15, 9, [], 1 / 2]
];

function findCaps(
  shape: BlockShape,
  face: FACE
): FaceDefinition[] {
  return shape.faces.filter(
    (definition) => definition.face === face && definition.cull === face
  );
}

describe("Built-in shapes", () => {
  it("are exactly what the default registry holds, in order", () => {
    assert.deepEqual(kShapes.map(({ id }) => id), kCases.map(([id]) => id));
  });

  for (const [index, [id, hint, faces, cullable, occludes, volume]] of kCases.entries()) {
    it(`${id} is a closed ${hint} of ${faces} faces, ${cullable} of them cullable`, () => {
      const shape = kShapes[index];
      assert.equal(shape.collisionHint, hint);
      assert.equal(shape.faces.length, faces);
      assert.equal(shape.faces.filter((face) => face.cull !== null).length, cullable);
      assert.deepEqual(FACES.filter((face) => shape.occludes(face)), [...occludes]);

      let enclosed = 0;
      for (const [face, { vertices, normal }] of shape.faces.entries()) {
        const [a, b, c, d] = vertices.map((vertex) => new THREE.Vector3(...vertex));
        const outward = new THREE.Vector3(...normal);
        assert.ok(vertices.length === 3 || vertices.length === 4, `face ${face}`);
        assert.ok(Math.abs(outward.length() - 1) < 1e-9, `face ${face} normal is not a unit`);
        assert.ok(
          outward.dot(b.clone().sub(a).cross(c.clone().sub(a))) > 0,
          `face ${face} points inward`
        );
        enclosed += a.dot(b.clone().cross(c)) / 6;
        enclosed += d ? a.dot(c.clone().cross(d)) / 6 : 0;
      }
      assert.ok(Math.abs(enclosed - volume) < 1e-9, `encloses ${enclosed}`);
    });
  }

  it("keep their geometry tied to the type, not the id", () => {
    assert.equal(new Cube("myCube").id, "myCube");
    assert.equal(new Pole("cross", "none", "myCross").faces.length, 18);
    assert.equal(new Pole("cross", "through", "myHub").faces.length, 30);
    assert.equal(new Wall("corner", "myCorner").faces.length, 10);
    for (const [type, face] of [["bottom", NegY], ["top", PosY]] as const) {
      const slab = new Slab(type, "slabBottom");
      assert.deepEqual(FACES.filter((side) => slab.occludes(side)), [face], type);
    }
  });

  it("end every joint arm on the same section as the straight piece", () => {
    const poles = kShapes.filter((shape) => shape instanceof Pole);
    const families = [
      [new Pole(), PosZ, poles],
      [new PoleY(), PosY, poles.filter(({ id }) => /(?:Up|Through)$/u.test(id))],
      [new Wall(), PosZ, kShapes.filter((shape) => shape instanceof Wall)]
    ] as const;
    for (const [straight, face, joints] of families) {
      assert.ok(joints.length > 0);
      const [end] = findCaps(straight, face);
      for (const joint of joints) {
        assert.deepEqual(findCaps(joint, face), [end], joint.id);
      }
    }
  });
});
