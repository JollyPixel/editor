// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import {
  BlockNet,
  BlockTransform
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import type { ModelBlock } from "#src/scene/blocks/index.ts";
import {
  assertCloseTo,
  at
} from "../fixtures/blocks.ts";
import {
  TEXTURE_SIZE,
  createHierarchyFixture
} from "../fixtures/hierarchy.ts";

// CONSTANTS
const kPlane = { type: "plane" } as const;
const kCone = { type: "cone", sides: 8 } as const;
const kConePivot = { x: 0, y: -0.25, z: 0 };
const kWide = { x: 2, y: 1, z: 1 };

function meshPosition(
  block: ModelBlock | undefined
): [number, number, number] {
  assert.ok(block);
  block.node.updateWorldMatrix(true, true);

  return block.mesh.getWorldPosition(new THREE.Vector3()).toArray();
}

describe("ModelHierarchy.createBlock", () => {
  test("creates the block and its UV net with one command, beside the nets in use", () => {
    const { hierarchy, actions, read } = createHierarchyFixture();
    const net = BlockNet.create();

    const first = hierarchy.createBlock("Head", null);
    assert.deepEqual(actions(), ["node-added"]);
    const second = hierarchy.createBlock("Body", null);

    assert.ok(first && second);
    assert.deepEqual(read(first).uv, net);
    assert.deepEqual(read(second).uv, BlockNet.create({ x: BlockNet.bounds(net).width, y: 0 }));
  });

  test("lands on the position of its nearest block parent, through a folder, or nowhere", () => {
    const { document, blocks, addBlock, hierarchy, folder } = createHierarchyFixture();
    const parent = addBlock({ transform: at(4) });
    const folderId = folder("Folder", parent.uuid);

    for (const parentId of [parent.uuid, folderId]) {
      const id = hierarchy.createBlock("Child", parentId);
      assert.ok(id);
      assert.equal(document.tree.nodes.get(id)?.parentId, parentId);
      assert.equal(blocks.get(id)?.node.parent, parent.node);
      assert.deepEqual(blocks.get(id)?.worldPosition.toArray(), [4, 0, 0]);
    }

    assert.equal(hierarchy.createBlock("Child", "missing"), null);
    assert.equal(document.tree.nodes.size, 4);
  });
});

describe("ModelHierarchy.reshape", () => {
  test("swaps the shape and its UV net in one command, keeping the net where it was", () => {
    const { hierarchy, actions, create, read } = createHierarchyFixture();
    create("Head");
    const body = create("Body");
    const origin = { x: BlockNet.bounds(BlockNet.create()).width, y: 0 };

    assert.equal(hierarchy.reshape(body, kPlane), true);
    assert.equal(hierarchy.reshape(body, kPlane), false);

    assert.deepEqual(read(body).shape, kPlane);
    assert.deepEqual(read(body).uv, BlockNet.create(origin, kPlane));
    assert.deepEqual(actions(), ["node-shape-changed"]);
  });

  test("moves the net to free texture space when the new shape would overlap another block", () => {
    const { hierarchy, create, read } = createHierarchyFixture();
    const floor = create("Floor", kPlane);
    const others = BlockNet.spaceAround(TEXTURE_SIZE, [read(create("Wall", kPlane))]);

    assert.equal(hierarchy.reshape(floor, { type: "box" }), true);

    assert.deepEqual(read(floor).shape, { type: "box" });
    assert.deepEqual(read(floor).uv, BlockNet.next(others, { type: "box" }));
  });

  test("carries a centred pivot to the new centre of mass in place, and keeps a moved one", () => {
    const { blocks, addBlock, hierarchy, create, read, actions } = createHierarchyFixture();
    const spire = create("Spire");
    const before = meshPosition(blocks.get(spire));

    assert.equal(hierarchy.reshape(spire, kCone), true);
    assert.deepEqual(read(spire).transform, { ...at(0, -0.25), pivotOffset: kConePivot });
    assert.deepEqual(meshPosition(blocks.get(spire)), before);
    assert.deepEqual(read(create("New cone", kCone)).transform.pivotOffset, kConePivot);

    const pivotOffset = { x: 0, y: 0.5, z: 0 };
    const { uuid } = addBlock({ transform: { ...at(1), pivotOffset } });
    actions();
    assert.equal(hierarchy.reshape(uuid, kCone), true);
    assert.deepEqual(read(uuid).transform.pivotOffset, pivotOffset);
    assert.deepEqual(actions(), ["node-shape-changed"]);
  });
});

describe("ModelHierarchy.transform", () => {
  test("a resize carries the UV net along at the same texel density, in one command", () => {
    const { hierarchy, actions, create, read } = createHierarchyFixture();
    const crate = create("Crate");
    const { transform, uv } = read(crate);

    hierarchy.transform(crate, { ...transform, position: { x: 3, y: 0, z: 0 } });
    assert.deepEqual(read(crate).uv, uv, "moved only");
    assert.equal(hierarchy.transform(crate, { ...transform, size: kWide }), true);

    assert.deepEqual(actions(), ["node-transformed", "node-transformed"]);
    const front = read(crate).uv.faces?.front;
    assert.ok(front !== undefined && !("shape" in front));
    assert.deepEqual([front.width, front.height], [32, 16]);
    assert.deepEqual(read(crate).transform.size, kWide);
  });

  test("needs transform rights alone, and a block no peer holds, as a reshape does", () => {
    let held: string | null = null;
    const { access, hierarchy, actions, create, read } = createHierarchyFixture({
      lockedBy: (uuid) => (uuid === held ? { clientId: "bob" } : null)
    });
    const crate = create("Crate");
    const { transform, uv } = read(crate);
    function edit(
      id = crate
    ) {
      return [
        hierarchy.canTransform(id),
        hierarchy.transform(id, { ...transform, size: kWide }),
        hierarchy.reshape(id, kPlane)
      ];
    }

    assert.deepEqual(edit("missing"), [false, false, false]);
    access.grant("hierarchy");
    assert.deepEqual(edit(), [false, false, false]);
    access.grant("transforms");
    held = crate;
    assert.deepEqual(edit(), [false, false, false]);
    assert.deepEqual(actions(), []);

    held = null;
    assert.deepEqual(edit(), [true, true, true]);
    assert.notDeepEqual(read(crate).uv, uv);
  });
});

describe("ModelHierarchy.centerPivot", () => {
  test("snaps an old cone's pivot to its centre of mass, once", () => {
    const { addBlock, hierarchy, read } = createHierarchyFixture();
    const { uuid } = addBlock({ shape: kCone, transform: at(1) });

    assert.deepEqual([hierarchy.canCenterPivot(uuid), hierarchy.centerPivot(uuid)], [true, true]);
    assert.deepEqual(read(uuid).transform.pivotOffset, kConePivot);
    assert.deepEqual([hierarchy.canCenterPivot(uuid), hierarchy.centerPivot(uuid)], [false, false]);
  });

  test("uses the parent's rest scale while an animation poses the parent", () => {
    const { blocks, addBlock, hierarchy } = createHierarchyFixture();
    const arm = addBlock({
      transform: BlockTransform.create({ scale: { x: 1, y: 2, z: 1 } })
    });
    const tip = addBlock({
      parentId: arm.uuid,
      shape: kCone,
      transform: BlockTransform.create({
        position: { x: 1, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: Math.PI / 2 }
      })
    });
    const rest = arm.transform;
    const before = meshPosition(tip);

    blocks.applyTransform(arm.uuid, { ...rest, scale: { x: 1, y: 1, z: 1 } });
    assert.equal(hierarchy.centerPivot(tip.uuid), true);
    blocks.applyTransform(arm.uuid, rest);

    assertCloseTo(new THREE.Vector3(...meshPosition(tip)), before);
  });
});
