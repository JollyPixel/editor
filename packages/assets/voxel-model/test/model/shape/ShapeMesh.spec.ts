// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlockShape } from "#src/model/shape/BlockShape.ts";
import { ShapeMesh } from "#src/model/shape/ShapeMesh.ts";
import type { BlockShapeJSON } from "#src/model/types.ts";

// CONSTANTS
const kUnit = { x: 1, y: 1, z: 1 };

describe("ShapeMesh", () => {
  test("covers every slot of a shape with its own vertex range", () => {
    const shapes: BlockShapeJSON[] = [
      BlockShape.box,
      { type: "plane" },
      { type: "cylinder", sides: 5 },
      { type: "cone", sides: 3 },
      { type: "torus", sides: 4, ringSides: 6, thickness: 0.4 }
    ];
    for (const shape of shapes) {
      const mesh = ShapeMesh.unit(shape);

      assert.deepEqual(Object.keys(mesh.faces).sort(), BlockShape.slots(shape).sort(), shape.type);
      assert.equal(mesh.positions.length, mesh.normals.length);
      assert.equal(mesh.positions.length / 3, mesh.uvs.length / 2);
    }
  });

  test("puts the centre of mass of a symmetric solid at its middle", () => {
    assert.deepEqual(ShapeMesh.unit(BlockShape.box).centroid(kUnit), { x: 0, y: 0, z: 0 });
    assert.deepEqual(ShapeMesh.unit({ type: "cylinder", sides: 4 }).centroid(kUnit), { x: 0, y: 0, z: 0 });
  });

  test("lowers a cone's centre of mass to a quarter of its height", () => {
    const centroid = ShapeMesh.unit({ type: "cone", sides: 4 }).centroid({ x: 2, y: 4, z: 2 });

    assert.deepEqual(centroid, { x: 0, y: -1, z: 0 });
  });

  test("shifts an odd-sided base towards its wider side and mirrors with the block", () => {
    const mesh = ShapeMesh.unit({ type: "cylinder", sides: 3 });
    const plain = mesh.centroid(kUnit);
    const mirrored = mesh.centroid(kUnit, { x: false, y: false, z: true });

    assert.ok(plain.z !== 0);
    assert.equal(mirrored.z, -plain.z);
  });

  test("takes the middle of a flat shape, which has no volume", () => {
    assert.deepEqual(ShapeMesh.unit({ type: "plane" }).centroid({ x: 3, y: 1, z: 2 }), { x: 0, y: 0, z: 0 });
  });

  test("is frozen", () => {
    const mesh = ShapeMesh.unit(BlockShape.box);

    assert.ok(Object.isFrozen(mesh.positions));
    assert.ok(Object.isFrozen(mesh.faces));
  });
});
