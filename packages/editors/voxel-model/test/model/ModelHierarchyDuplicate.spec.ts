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
import type { DuplicateOptions } from "#src/model/index.ts";
import type { ModelBlock } from "#src/scene/blocks/index.ts";
import {
  assertCloseTo,
  at
} from "../fixtures/blocks.ts";
import {
  NO_MIRROR,
  createHierarchyFixture
} from "../fixtures/hierarchy.ts";

// CONSTANTS
const kCone: BlockShapeJSON = { type: "cone", sides: 8 };
const kLayout: UVLayoutData = {
  state: "stacked",
  rect: { x: 7, y: 0, width: 16, height: 16 }
};

function createFixture() {
  const fixture = createHierarchyFixture();

  function duplicate(
    id: string,
    options: Partial<DuplicateOptions> = {}
  ): string {
    fixture.commands.length = 0;
    const duplicateId = fixture.hierarchy.duplicate(id, {
      name: "Copy",
      includeChildren: false,
      mirrorAxes: NO_MIRROR,
      ...options
    });
    assert.ok(duplicateId !== null);

    return duplicateId;
  }

  return { ...fixture, duplicate };
}

function meshCentre(
  block: ModelBlock | undefined
): THREE.Vector3 {
  assert.ok(block);
  block.mesh.updateWorldMatrix(true, false);

  return new THREE.Box3().setFromObject(block.mesh).getCenter(new THREE.Vector3());
}

describe("ModelHierarchy.duplicate", () => {
  test("copies a block in place, with everything but its id and name, as one command", () => {
    const { document, blocks, addBlock, duplicate, read, actions } = createFixture();
    const materialId = document.addMaterial({ name: "Metal" }) ?? undefined;
    const source = addBlock({
      name: "Arm",
      materialId,
      shape: kCone,
      transform: at(1, 2, 3),
      flipAxes: { x: false, y: true, z: false },
      uv: kLayout
    });

    const id = duplicate(source.uuid, { name: "Left Arm" });

    assert.deepEqual(actions(), ["node-added"]);
    assert.deepEqual(read(id), { ...read(source.uuid), id, name: "Left Arm" });
    assert.equal(document.tree.materials.size, 1);
    assertCloseTo(meshCentre(blocks.get(id)), meshCentre(source).toArray());
  });

  test("copies a subtree only when asked, renaming the blocks that keep their block parent", () => {
    const { addBlock, hierarchy, folder, duplicate, shape } = createFixture();
    const limbs = folder("Limbs");
    const arm = addBlock({ name: "Arm", parentId: limbs });
    addBlock({ name: "Hand", parentId: arm.uuid });

    const copy = duplicate(limbs, { name: "Limbs Copy", includeChildren: true });
    assert.equal(hierarchy.isFolder(copy), true);
    duplicate(limbs, { name: "Empty" });

    assert.deepEqual(shape(), [
      ["Limbs", [["Arm", ["Hand"]]]],
      "Empty",
      ["Limbs Copy", [["Arm 2", ["Hand"]]]]
    ]);
  });

  test("lands right after its source among its siblings, never under one's name", () => {
    const { addBlock, folder, duplicate, shape } = createFixture();
    const parentId = folder("Limbs");
    const arm = addBlock({ name: "Arm", parentId });
    addBlock({ name: "Leg", parentId });
    const torso = addBlock({ name: "Torso" });
    addBlock({ name: "Copy" });

    duplicate(arm.uuid, { name: "Arm Copy" });
    duplicate(torso.uuid);

    assert.deepEqual(shape(), [["Limbs", ["Arm", "Arm Copy", "Leg"]], "Torso", "Copy 2", "Copy"]);
  });

  test("mirrors the copy, cancelling the source's flip on the mirrored axis", () => {
    const { blocks, addBlock, duplicate, read } = createFixture();
    const source = addBlock({
      shape: kCone,
      flipAxes: { x: true, y: true, z: false },
      transform: BlockTransform.create({
        position: { x: 1, y: 2, z: 0 },
        pivotOffset: { x: 0.25, y: -0.5, z: 0 }
      })
    });

    const id = duplicate(source.uuid, { mirrorAxes: { ...NO_MIRROR, y: true } });

    assert.deepEqual(read(id).flipAxes, { x: true, y: false, z: false });
    assert.deepEqual(read(id).transform.position, { x: 1, y: -2, z: 0 });
    assertCloseTo(
      meshCentre(blocks.get(id)),
      meshCentre(source).multiply(new THREE.Vector3(1, -1, 1)).toArray()
    );
  });

  test("returns null for an unknown source", () => {
    const { hierarchy } = createFixture();
    const options = { name: "Copy", includeChildren: true, mirrorAxes: NO_MIRROR };

    assert.equal(hierarchy.duplicate("missing", options), null);
  });
});
