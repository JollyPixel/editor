// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  faceUvs,
  faceUvSpan,
  projectFaceUv
} from "../../../../src/document/blocks/face/index.ts";
import {
  BlockShapeRegistry
} from "../../../../src/document/blocks/shape/index.ts";
import {
  FACE,
  type Vec2,
  type Vec3
} from "../../../../src/document/geometry/faceDirection.ts";

describe("face uvs", () => {
  it("read a face from outside the block, so u grows rightward", () => {
    const cases: [FACE, Vec3, Vec2][] = [
      [FACE.PosX, [1, 0.25, 0.75], [0.25, 0.25]],
      [FACE.NegX, [0, 0.25, 0.75], [0.75, 0.25]],
      [FACE.PosZ, [0.75, 0.25, 1], [0.75, 0.25]],
      [FACE.NegZ, [0.75, 0.25, 0], [0.25, 0.25]],
      [FACE.PosY, [0.75, 1, 0.25], [0.25, 0.25]],
      [FACE.NegY, [0.75, 0, 0.25], [0.25, 0.75]]
    ];
    for (const [face, vertex, uv] of cases) {
      assert.deepEqual(projectFaceUv(face, vertex), uv, `face ${face}`);
      assert.deepEqual(faceUvs(face, [vertex, vertex]), [uv, uv], `face ${face}`);
    }
  });

  it("span the slope length, except on a face leaning along both axes", () => {
    const third = Math.sqrt(1 / 3);
    const cases: [name: string, FACE, normal: Vec3, u: number, v: number][] = [
      ["axis-aligned", FACE.PosZ, [0, 0, 1], 1, 1],
      ["ramp", FACE.PosY, [0, Math.SQRT1_2, -Math.SQRT1_2], 1, Math.SQRT2],
      ["leaning along u", FACE.PosZ, [Math.SQRT1_2, 0, Math.SQRT1_2], Math.SQRT2, 1],
      ["leaning along both", FACE.PosY, [-third, third, -third], 1, 1],
      ["parallel to the face", FACE.PosY, [1, 0, 0], 1, 1]
    ];
    for (const [name, face, normal, u, v] of cases) {
      const span = faceUvSpan(face, normal);
      assert.ok(Math.abs(span.u - u) < 1e-9 && Math.abs(span.v - v) < 1e-9, name);
    }
  });
});

describe("built-in shape uv convention", () => {
  for (const shape of BlockShapeRegistry.createDefault()) {
    it(`${shape.id} never mirrors a tile nor stretches an unsheared edge`, () => {
      shape.faces.forEach(({ face, normal, uvs, vertices, span = { u: 1, v: 1 } }, index) => {
        const label = `face ${index} (${face})`;
        const points = vertices.map((vertex) => new THREE.Vector3(...vertex));
        const texels = uvs.map(([u, v]) => new THREE.Vector2(u * span.u, v * span.v));
        const winding = points[1].clone().sub(points[0])
          .cross(points[2].clone().sub(points[0]))
          .dot(new THREE.Vector3(...normal));
        const uvWinding = texels[1].clone().sub(texels[0]).cross(texels[2].clone().sub(texels[0]));
        assert.equal(Math.sign(winding), Math.sign(uvWinding), `${label} reads back to front`);

        const axisAligned = normal.filter((n) => n !== 0).length === 1;
        if (!axisAligned && span.u === 1 && span.v === 1) {
          return;
        }
        points.forEach((point, edge) => {
          const next = (edge + 1) % points.length;
          const stretch = texels[edge].distanceTo(texels[next]) - point.distanceTo(points[next]);
          assert.ok(Math.abs(stretch) < 1e-6, `${label} edge ${edge} is stretched`);
        });
      });
    });
  }
});
