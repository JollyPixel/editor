// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { BlockBody } from "#src/runtime/blocks/BlockBody.ts";
import { BlockNode } from "#src/runtime/blocks/BlockNode.ts";

// CONSTANTS
const kUnit = new THREE.Vector3(1, 1, 1);
const kNoFlip = { x: false, y: false, z: false };

function createBody() {
  return new BlockBody({
    shape: { type: "box" },
    size: kUnit,
    texture: new THREE.Texture()
  });
}

describe("BlockBody", () => {
  test("rebuilds its geometry for another shape or flip only, freeing the old one", () => {
    const body = createBody();
    const { geometry, material: { map } } = body.mesh;
    let disposed = 0;
    geometry.addEventListener("dispose", () => disposed++);

    assert.equal(body.rebuild({ shape: { type: "box" }, flip: kNoFlip }), false);
    assert.equal(body.mesh.geometry, geometry);

    assert.equal(body.rebuild({ shape: { type: "plane" } }), true);
    assert.equal(disposed, 1);
    assert.notEqual(body.mesh.geometry, geometry);
    assert.deepEqual([body.shape, body.flip], [{ type: "plane" }, kNoFlip]);
    assert.deepEqual(Object.keys(body.faces), ["top"]);
    assert.equal(body.mesh.material.map, map);

    assert.equal(body.rebuild({ flip: { ...kNoFlip, x: true } }), true);
    assert.deepEqual([body.shape, body.flip], [{ type: "plane" }, { ...kNoFlip, x: true }]);
  });

  test("resizes its geometry in place, beyond the third decimal only", () => {
    const body = createBody();
    const { geometry } = body.mesh;

    body.resize(new THREE.Vector3(1.0001, 1, 1));
    assert.deepEqual(body.size, kUnit);

    body.resize(new THREE.Vector3(2, 1, 4));
    assert.deepEqual(body.size.toArray(), [2, 1, 4]);
    assert.equal(body.mesh.geometry, geometry);
    geometry.computeBoundingBox();
    assert.deepEqual(geometry.boundingBox?.max.toArray(), [1, 0.5, 2]);
  });

  test("moves its box around the pivot and restores the UVs of each face", () => {
    const body = createBody();
    const uv = body.mesh.geometry.getAttribute("uv");
    const base = [...uv.array];

    body.moveBoxAroundPivot(new THREE.Vector3(1, 2, 3));
    uv.array.fill(0.5);
    body.restoreBaseUv();

    assert.deepEqual(body.pivotOffset.toArray(), [1, 2, 3]);
    assert.deepEqual(body.mesh.position.toArray(), [-1, -2, -3]);
    assert.deepEqual([...uv.array], base);
  });

  test("dispose frees its geometry and material and leaves its parent", () => {
    const body = createBody();
    const parent = new THREE.Group().add(body.node);
    const disposed: string[] = [];
    body.mesh.geometry.addEventListener("dispose", () => disposed.push("geometry"));
    body.mesh.material.addEventListener("dispose", () => disposed.push("material"));

    body.dispose();

    assert.deepEqual(disposed, ["geometry", "material"]);
    assert.deepEqual(parent.children, []);
  });
});

test("BlockNode scales along the axes of its parent, so a turned child is not sheared", () => {
  const parent = new BlockNode();
  const child = new BlockNode();
  parent.add(child);
  parent.scale.set(2, 1, 1);
  child.rotation.z = Math.PI / 2;
  child.position.x = 1;
  parent.updateMatrixWorld(true);

  const tip = new THREE.Vector3(1, 0, 0).applyMatrix4(child.matrixWorld);

  assert.deepEqual(tip.toArray().map((value) => Number(value.toFixed(6))), [2, 2, 0]);
  assert.partialDeepStrictEqual(child.effectiveScale, { x: 2, y: 1, z: 1 });
});
