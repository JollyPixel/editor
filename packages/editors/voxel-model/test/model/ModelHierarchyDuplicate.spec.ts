// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  BlockTransform,
  type BlockShapeJSON,
  type UVLayoutData
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import type { ModelBlock } from "#src/scene/blocks/index.ts";
import {
  NO_MIRROR,
  at,
  createHierarchyFixture,
  readShape
} from "../fixtures/hierarchy.ts";

// CONSTANTS
const kCone: BlockShapeJSON = { type: "cone", sides: 8 };

function meshCentre(
  block: ModelBlock | undefined
): THREE.Vector3 {
  assert.ok(block);
  block.mesh.updateWorldMatrix(true, false);

  return new THREE.Box3().setFromObject(block.mesh).getCenter(new THREE.Vector3());
}

function assertNear(
  actual: THREE.Vector3,
  expected: THREE.Vector3
): void {
  assert.ok(
    actual.distanceTo(expected) < 1e-6,
    `${actual.toArray()} is not ${expected.toArray()}`
  );
}

function layoutAt(
  x: number
): UVLayoutData {
  return {
    state: "stacked",
    rect: { x, y: 0, width: 16, height: 16 }
  };
}

describe("ModelHierarchy.duplicate", () => {
  test("copies a block under the given name with its UV layout", () => {
    const { document, blocks, addBlock, hierarchy } = createHierarchyFixture();
    const source = addBlock({
      name: "Arm",
      transform: at(1, 2, 3),
      uv: layoutAt(7)
    });

    const duplicateId = hierarchy.duplicate(source.uuid, {
      name: "Left Arm",
      includeChildren: false,
      mirrorAxes: NO_MIRROR
    });

    assert.ok(duplicateId);
    assert.equal(blocks.get(duplicateId)?.name, "Left Arm");
    assert.deepEqual(blocks.get(duplicateId)?.transform, source.transform);
    assert.deepEqual(document.tree.nodes.block(duplicateId)?.uv, layoutAt(7));
  });

  test("gives the copy of a block the same material and shape", () => {
    const { document, blocks, addBlock, hierarchy } = createHierarchyFixture();
    const metalId = document.addMaterial({ name: "Metal" });
    assert.ok(metalId !== null);
    const source = addBlock({ materialId: metalId, shape: { type: "plane" } });

    const duplicateId = hierarchy.duplicate(source.uuid, {
      name: "Copy",
      includeChildren: false,
      mirrorAxes: NO_MIRROR
    });

    assert.ok(duplicateId !== null);
    assert.equal(document.tree.nodes.block(duplicateId)?.materialId, metalId);
    assert.equal(document.tree.materials.size, 1);
    assert.deepEqual(document.tree.nodes.block(duplicateId)?.shape, { type: "plane" });
    assert.deepEqual(blocks.get(duplicateId)?.shape, { type: "plane" });
  });

  test("keeps the flip of a flipped block on its copy", () => {
    const { document, blocks, addBlock, hierarchy } = createHierarchyFixture();
    const flipAxes = { x: false, y: true, z: false };
    const source = addBlock({ shape: kCone, flipAxes, transform: at(0, 2) });

    const duplicateId = hierarchy.duplicate(source.uuid, {
      name: "Copy",
      includeChildren: false,
      mirrorAxes: NO_MIRROR
    });

    assert.ok(duplicateId !== null);
    assert.deepEqual(document.tree.nodes.block(duplicateId)?.flipAxes, flipAxes);
    assertNear(meshCentre(blocks.get(duplicateId)), meshCentre(source));
  });

  test("copies a folder subtree, renaming the blocks that keep their block parent", () => {
    const { addBlock, hierarchy } = createHierarchyFixture();
    const folderId = hierarchy.createFolder("Limbs", null);
    const arm = addBlock({ name: "Arm", parentId: folderId });
    addBlock({ name: "Hand", parentId: arm.uuid });

    assert.ok(folderId !== null);
    const duplicateId = hierarchy.duplicate(folderId, {
      name: "Limbs Copy",
      includeChildren: true,
      mirrorAxes: NO_MIRROR
    });

    assert.deepEqual(readShape(hierarchy.nodes()), [
      ["Limbs", [["Arm", ["Hand"]]]],
      ["Limbs Copy", [["Arm 2", ["Hand"]]]]
    ]);
    assert.ok(duplicateId && hierarchy.isFolder(duplicateId));
  });

  test("never gives the copied block a sibling's name", () => {
    const { addBlock, hierarchy } = createHierarchyFixture();
    const source = addBlock({ name: "Arm" });
    addBlock({ name: "Arm Copy" });

    const duplicateId = hierarchy.duplicate(source.uuid, {
      name: "Arm Copy",
      includeChildren: false,
      mirrorAxes: NO_MIRROR
    });

    assert.equal(hierarchy.nodes().find(({ id }) => id === duplicateId)?.name, "Arm Copy 2");
  });

  test("leaves the children behind unless asked for them", () => {
    const { addBlock, hierarchy } = createHierarchyFixture();
    const body = addBlock({ name: "Body" });
    addBlock({ name: "Head", parentId: body.uuid });

    hierarchy.duplicate(body.uuid, {
      name: "Body Copy",
      includeChildren: false,
      mirrorAxes: NO_MIRROR
    });

    assert.deepEqual(readShape(hierarchy.nodes()), [
      ["Body", ["Head"]],
      "Body Copy"
    ]);
  });

  test("lands right after its source among its siblings", () => {
    const { addBlock, hierarchy } = createHierarchyFixture();
    const folderId = hierarchy.createFolder("Limbs", null);
    const arm = addBlock({ name: "Arm", parentId: folderId });
    addBlock({ name: "Leg", parentId: folderId });
    const torso = addBlock({ name: "Torso" });
    addBlock({ name: "Head" });

    hierarchy.duplicate(arm.uuid, {
      name: "Arm Copy",
      includeChildren: false,
      mirrorAxes: NO_MIRROR
    });
    hierarchy.duplicate(torso.uuid, {
      name: "Torso Copy",
      includeChildren: false,
      mirrorAxes: NO_MIRROR
    });

    assert.deepEqual(readShape(hierarchy.nodes()), [
      ["Limbs", ["Arm", "Arm Copy", "Leg"]],
      "Torso",
      "Torso Copy",
      "Head"
    ]);
  });

  test("adds a copy in place as one command", () => {
    const { addBlock, hierarchy, commands } = createHierarchyFixture();
    const arm = addBlock({ name: "Arm" });
    addBlock({ name: "Leg" });
    commands.length = 0;

    hierarchy.duplicate(arm.uuid, {
      name: "Arm Copy",
      includeChildren: false,
      mirrorAxes: NO_MIRROR
    });

    assert.deepEqual(commands.map(({ action }) => action), ["node-added"]);
  });

  test("mirrors every duplicated block when an axis is requested", () => {
    const { document, blocks, addBlock, hierarchy } = createHierarchyFixture();
    const source = addBlock({ transform: at(2) });
    const mirrorAxes = { x: true, y: false, z: false };

    const duplicateId = hierarchy.duplicate(source.uuid, {
      name: "Mirror",
      includeChildren: false,
      mirrorAxes
    });

    assert.ok(duplicateId !== null);
    assert.deepStrictEqual(
      blocks.get(duplicateId)?.worldPosition,
      new THREE.Vector3(-2, 0, 0)
    );
    assert.deepEqual(document.tree.nodes.block(duplicateId)?.flipAxes, mirrorAxes);
    assert.deepEqual(
      document.tree.nodes.block(duplicateId)?.transform.position,
      { x: -2, y: 0, z: 0 }
    );
  });

  test("mirrors a flipped block by cancelling its flip on the mirrored axis", () => {
    const { document, blocks, addBlock, hierarchy } = createHierarchyFixture();
    const source = addBlock({
      shape: kCone,
      flipAxes: { x: true, y: true, z: false },
      transform: BlockTransform.create({
        position: { x: 1, y: 2, z: 0 },
        pivotOffset: { x: 0.25, y: -0.5, z: 0 }
      })
    });

    const duplicateId = hierarchy.duplicate(source.uuid, {
      name: "Mirror",
      includeChildren: false,
      mirrorAxes: { x: false, y: true, z: false }
    });

    assert.ok(duplicateId !== null);
    assert.deepEqual(
      document.tree.nodes.block(duplicateId)?.flipAxes,
      { x: true, y: false, z: false }
    );
    assertNear(
      meshCentre(blocks.get(duplicateId)),
      meshCentre(source).multiply(new THREE.Vector3(1, -1, 1))
    );
  });

  test("returns null for an unknown source", () => {
    const { hierarchy } = createHierarchyFixture();

    assert.equal(
      hierarchy.duplicate("missing", { name: "Copy", includeChildren: true, mirrorAxes: NO_MIRROR }),
      null
    );
  });
});
