// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { BlockTransform } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { VOXEL_MODEL_PREFERENCES } from "#src/preferences.ts";
import { createGizmoFixture } from "../../../fixtures/gizmo.ts";

// CONSTANTS
const kRight = new THREE.Vector3(1, 0, 0);

function assertNear(
  actual: number,
  expected: number
): void {
  assert.ok(Math.abs(actual - expected) < 1e-6, `expected ${expected}, received ${actual}`);
}

describe("TransformGizmo snapping", () => {
  test("moves a block by its faces, and freely while Alt is held", () => {
    const { addBlock, drag } = createGizmoFixture();
    const block = addBlock({
      transform: BlockTransform.create({
        position: { x: 0.07, y: 0, z: 0 },
        size: { x: 0.6, y: 1, z: 1 }
      })
    });

    assertNear(drag(block, "pos", "x-positive", kRight).position.x - 0.3, 0.75);
    const free = drag(block, "pos", "x-positive", new THREE.Vector3(0.1, 0, 0), { altKey: true });
    assertNear(free.position.x, 1.15);
  });

  test("moves freely once snapping is off", () => {
    const { addBlock, drag, snapping } = createGizmoFixture();
    const block = addBlock();
    snapping.toggle();

    assertNear(drag(block, "pos", "x-positive", new THREE.Vector3(0.1, 0, 0)).position.x, 0.1);
  });

  test("stretches the dragged side onto the grid and keeps the other side and the pivot centred", () => {
    for (const [handle, travel, low, high] of [
      ["x-positive", 0.8, -0.5, 1.25],
      ["x-negative", -0.8, -1.25, 0.5]
    ] as const) {
      const { addBlock, drag } = createGizmoFixture();

      const { position, size, pivotOffset } = drag(
        addBlock(),
        "size",
        handle,
        new THREE.Vector3(travel, 0, 0)
      );

      assertNear(position.x - (size.x / 2), low);
      assertNear(position.x + (size.x / 2), high);
      assert.deepEqual(pivotOffset, { x: 0, y: 0, z: 0 });
      assert.deepEqual([size.y, size.z, position.y, position.z], [1, 1, 0, 0]);
    }
  });

  test("leaves a pivot the modeler moved in place while stretching a side", () => {
    const { addBlock, drag } = createGizmoFixture();
    const block = addBlock({
      transform: BlockTransform.create({ pivotOffset: { x: -0.5, y: 0, z: 0 } })
    });

    const { position, size, pivotOffset } = drag(block, "size", "x-positive", kRight);

    assertNear(position.x, 0);
    assertNear(size.x, 2);
    assertNear(pivotOffset.x, -1);
  });

  test("stretches one side freely by the pointer travel with snapping off", () => {
    const { addBlock, drag, snapping } = createGizmoFixture();
    snapping.toggle();

    const { position, size } = drag(addBlock(), "size", "x-positive", new THREE.Vector3(0.3, 0, 0));

    assertNear(size.x, 1.3);
    assertNear(position.x, 0.15);
  });

  test("keeps a block at least one hundredth thick when a side is pushed through the other", () => {
    const { addBlock, drag, snapping } = createGizmoFixture();
    snapping.toggle();

    const { position, size } = drag(addBlock(), "size", "x-positive", new THREE.Vector3(-3, 0, 0));

    assertNear(size.x, 0.01);
    assertNear(position.x - (size.x / 2), -0.5);
  });

  test("puts a dragged pivot on the grid and leaves the block in place", () => {
    const { addBlock, drag } = createGizmoFixture();
    const block = addBlock();

    const { position, pivotOffset } = drag(block, "pivot", "x-positive", new THREE.Vector3(0.45, 0, 0));

    assertNear(position.x, 0.5);
    assertNear(pivotOffset.x, 0.5);
  });

  test("uses the steps of the preferences", () => {
    const { addBlock, drag, preferences } = createGizmoFixture();
    preferences.update(VOXEL_MODEL_PREFERENCES, { snapTo: "pivot", snapMove: 2 });

    assertNear(drag(addBlock(), "pos", "x-positive", new THREE.Vector3(1.2, 0, 0)).position.x, 2);
  });
});
