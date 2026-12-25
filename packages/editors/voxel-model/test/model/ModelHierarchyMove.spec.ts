// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { at } from "../fixtures/blocks.ts";
import { createHierarchyFixture } from "../fixtures/hierarchy.ts";

describe("ModelHierarchy.move", () => {
  test("keeps the world position of a block moved in and out of another transform parent", () => {
    const { document, scene, addBlock, hierarchy, folder, commands } = createHierarchyFixture();
    const anchor = addBlock({ transform: at(10) });
    const block = addBlock({ transform: at(3, 2) });
    const { nodes } = document.tree;
    const folderId = folder("Folder", anchor.uuid);

    for (const [parentId, node, x] of [
      [anchor.uuid, anchor.node, -7],
      [folderId, anchor.node, -7],
      [null, scene, 3]
    ] as const) {
      hierarchy.move(block.uuid, parentId);
      scene.updateMatrixWorld(true);
      assert.equal(nodes.get(block.uuid)?.parentId, parentId);
      assert.equal(block.node.parent, node);
      assert.deepEqual(block.transform.position, { x, y: 2, z: 0 });
      assert.deepEqual(block.worldPosition.toArray(), [3, 2, 0]);
    }
    assert.deepEqual(
      commands.map((command) => command.action === "node-moved" && command.transforms.map(({ id }) => id)),
      [[block.uuid], [], [block.uuid]],
      "one command each, with a transform only for a new transform parent"
    );
  });

  test("moving a folder carries the blocks of its subtree in the same command", () => {
    const { scene, addBlock, hierarchy, folder, shape, commands } = createHierarchyFixture();
    const anchor = addBlock({ name: "Anchor", transform: at(10) });
    const outer = folder("Outer");
    const block = addBlock({ name: "Block", parentId: folder("Inner", outer), transform: at(1) });
    const nested = addBlock({ name: "Nested", parentId: block.uuid });
    commands.length = 0;

    hierarchy.move(outer, anchor.uuid);
    scene.updateMatrixWorld(true);

    assert.deepEqual(shape(), [["Anchor", [["Outer", [["Inner", [["Block", ["Nested"]]]]]]]]]);
    assert.deepEqual([block.node.parent, nested.node.parent], [anchor.node, block.node]);
    assert.deepEqual(block.worldPosition.toArray(), [1, 0, 0]);
    assert.partialDeepStrictEqual(commands, [{
      action: "node-moved",
      id: outer,
      parentId: anchor.uuid,
      transforms: [{ id: block.uuid }]
    }]);
    assert.equal(commands.length, 1);
  });

  test("places a node before a sibling, or last without one, but never into its own subtree", () => {
    const { addBlock, hierarchy, folder, shape } = createHierarchyFixture();
    const a = folder("A");
    const b = addBlock({ name: "B" });
    const c = addBlock({ name: "C" });

    hierarchy.move(c.uuid, null, b.uuid);
    assert.deepEqual(shape(), ["A", "C", "B"]);
    hierarchy.move(c.uuid, null);
    assert.deepEqual(shape(), ["A", "B", "C"]);
    hierarchy.move(a, folder("Inner", a));
    assert.deepEqual(shape(), [["A", ["Inner"]], "B", "C"]);
  });
});

describe("ModelHierarchy.remove", () => {
  test("with children, removes the whole subtree as one command", () => {
    const { blocks, addBlock, hierarchy, folder, shape, commands } = createHierarchyFixture();
    const id = folder("Limbs");
    addBlock({ parentId: id });
    commands.length = 0;

    assert.equal(hierarchy.remove(id, { withChildren: true }), true);

    assert.deepEqual([shape(), blocks.size], [[], 0]);
    assert.deepEqual(commands, [{ action: "node-removed", id }]);
  });

  test("without children, promotes them in place, where the removed node stood", () => {
    const { document, scene, addBlock, hierarchy, folder, shape } = createHierarchyFixture();
    const root = addBlock({ name: "Root", transform: at(1) });
    const parentId = root.uuid;
    addBlock({ name: "First", parentId });
    const middle = addBlock({ name: "Middle", parentId, transform: at(2) });
    addBlock({ name: "Last", parentId });
    const leaf = addBlock({ name: "Leaf", parentId: middle.uuid, transform: at(4) });
    const limbs = folder("Limbs", middle.uuid);
    const arm = addBlock({ name: "Arm", parentId: limbs });

    hierarchy.remove(middle.uuid, { withChildren: false });
    scene.updateMatrixWorld(true);
    assert.deepEqual(shape(), [["Root", ["First", "Leaf", ["Limbs", ["Arm"]], "Last"]]]);
    assert.deepEqual([leaf.node.parent, arm.node.parent], [root.node, root.node]);
    assert.deepEqual(leaf.worldPosition.toArray(), [7, 0, 0]);
    assert.deepEqual(arm.worldPosition.toArray(), [3, 0, 0]);

    hierarchy.remove(limbs, { withChildren: false });
    assert.deepEqual(shape(), [["Root", ["First", "Leaf", "Arm", "Last"]]]);
    assert.equal(document.tree.nodes.get(arm.uuid)?.parentId, root.uuid);
  });
});
