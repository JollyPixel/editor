// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { BlockTransform } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import type { ModelBlocks } from "#src/scene/blocks/index.ts";
import {
  at,
  createHierarchyFixture
} from "../fixtures/hierarchy.ts";

// CONSTANTS
const kCone = { type: "cone", sides: 8 } as const;

function meshAt(
  blocks: ModelBlocks,
  uuid: string
): THREE.Vector3 {
  const block = blocks.get(uuid);
  assert.ok(block);
  block.node.updateMatrixWorld(true);

  return block.mesh.getWorldPosition(new THREE.Vector3());
}

describe("ModelHierarchy pivot on the centre of mass", () => {
  test("pivots a new cone created on its centre of mass", () => {
    const { document, hierarchy } = createHierarchyFixture();

    const uuid = hierarchy.createBlock("Spire", null, kCone);

    assert.ok(uuid);
    assert.deepEqual(document.tree.nodes.block(uuid)?.transform.pivotOffset, { x: 0, y: -0.25, z: 0 });
  });

  test("reshaping carries a centred pivot to the new centre of mass, leaving the block in place", () => {
    const { document, blocks, hierarchy } = createHierarchyFixture();
    const uuid = hierarchy.createBlock("Spire", null);
    assert.ok(uuid);
    const before = meshAt(blocks, uuid);

    assert.equal(hierarchy.reshape(uuid, kCone), true);

    const block = document.tree.nodes.block(uuid);
    assert.deepEqual(block?.transform.pivotOffset, { x: 0, y: -0.25, z: 0 });
    assert.deepEqual(block?.transform.position, { x: 0, y: -0.25, z: 0 });
    assert.ok(meshAt(blocks, uuid).distanceTo(before) < 1e-9);
  });

  test("reshaping keeps a pivot the modeler moved", () => {
    const { document, addBlock, hierarchy, commands } = createHierarchyFixture();
    const pivotOffset = { x: 0, y: 0.5, z: 0 };
    const block = addBlock({ transform: { ...at(1), pivotOffset } });
    commands.length = 0;

    assert.equal(hierarchy.reshape(block.uuid, kCone), true);

    assert.deepEqual(document.tree.nodes.block(block.uuid)?.transform.pivotOffset, pivotOffset);
    assert.deepEqual(commands.map(({ action }) => action), ["node-shape-changed"]);
  });

  test("centerPivot snaps an old cone's pivot to its centre of mass, once", () => {
    const { document, addBlock, hierarchy } = createHierarchyFixture();
    const block = addBlock({ shape: kCone, transform: at(1) });

    assert.equal(hierarchy.canCenterPivot(block.uuid), true);
    assert.equal(hierarchy.centerPivot(block.uuid), true);

    assert.deepEqual(document.tree.nodes.block(block.uuid)?.transform.pivotOffset, { x: 0, y: -0.25, z: 0 });
    assert.equal(hierarchy.canCenterPivot(block.uuid), false);
    assert.equal(hierarchy.centerPivot(block.uuid), false);
  });

  test("centerPivot uses the parent's rest scale while an animation poses the parent", () => {
    const { blocks, addBlock, hierarchy } = createHierarchyFixture();
    const arm = addBlock({
      name: "Arm",
      transform: BlockTransform.create({ scale: { x: 1, y: 2, z: 1 } })
    });
    const tip = addBlock({
      name: "Tip",
      parentId: arm.uuid,
      shape: kCone,
      transform: BlockTransform.create({
        position: { x: 1, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: Math.PI / 2 }
      })
    });
    const rest = arm.transform;
    const before = meshAt(blocks, tip.uuid);
    blocks.applyTransform(arm.uuid, { ...rest, scale: { x: 1, y: 1, z: 1 } });

    assert.equal(hierarchy.centerPivot(tip.uuid), true);
    blocks.applyTransform(arm.uuid, rest);

    assert.ok(meshAt(blocks, tip.uuid).distanceTo(before) < 1e-9);
  });
});
