// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import type { ModelBlock } from "#src/scene/blocks/ModelBlock.ts";
import { createBlock } from "./blockHelpers.ts";

// CONSTANTS
const kEpsilon = 1e-6;

describe("ModelBlock centre of mass", () => {
  const kCone = { type: "cone", sides: 8 } as const;

  function placedCone(
    pivotOffset: THREE.Vector3
  ): ModelBlock {
    const block = createBlock({
      shape: kCone,
      position: new THREE.Vector3(2, 0, 0),
      pivotOffset,
      rotation: new THREE.Euler(0, Math.PI / 4, Math.PI / 6)
    });
    new THREE.Scene().add(block.node);
    block.node.updateMatrixWorld(true);

    return block;
  }

  test("resizing keeps a centred pivot on the centre of mass, and the cone's middle in place", () => {
    const block = placedCone(new THREE.Vector3(0, -0.25, 0));
    const before = block.mesh.getWorldPosition(new THREE.Vector3());

    block.resizeKeepingCentroidPivot(new THREE.Vector3(1, 4, 1));

    assert.deepEqual(block.pivotOffset.toArray(), [0, -1, 0]);
    assert.ok(block.mesh.getWorldPosition(new THREE.Vector3()).distanceTo(before) < kEpsilon);
  });

  test("resizing leaves a pivot the modeler moved where it is", () => {
    const block = placedCone(new THREE.Vector3(0, 0.5, 0));
    const position = block.position;

    block.resizeKeepingCentroidPivot(new THREE.Vector3(1, 4, 1));

    assert.deepEqual(block.pivotOffset.toArray(), [0, 0.5, 0]);
    assert.deepEqual(block.position, position);
  });
});
