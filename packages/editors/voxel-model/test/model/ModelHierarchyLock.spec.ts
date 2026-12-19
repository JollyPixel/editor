// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  at,
  createHierarchyFixture
} from "../fixtures/hierarchy.ts";

describe("ModelHierarchy.lock", () => {
  test("locks a folder with everything under it and unlocks it again", () => {
    const { addBlock, hierarchy, commands } = createHierarchyFixture();
    const folder = hierarchy.createFolder("Folder", null);
    assert.ok(folder !== null);
    const block = addBlock({ parentId: folder });
    const child = addBlock({ parentId: block.uuid });
    const other = addBlock();
    commands.length = 0;

    assert.equal(hierarchy.lock(folder, true), true);
    assert.deepEqual(
      [folder, block.uuid, child.uuid, other.uuid].map((id) => hierarchy.isLocked(id)),
      [true, true, true, false]
    );

    assert.equal(hierarchy.lock(folder, false), true);
    assert.equal(hierarchy.isLocked(child.uuid), false);
    assert.deepEqual(
      commands.map((command) => command.action),
      ["node-lock-changed", "node-lock-changed"]
    );
  });

  test("sends nothing when the node already has the asked state or the right is missing", () => {
    const { addBlock, hierarchy, access, commands } = createHierarchyFixture();
    const folder = hierarchy.createFolder("Folder", null);
    assert.ok(folder !== null);
    const block = addBlock({ parentId: folder });
    hierarchy.lock(folder, true);
    commands.length = 0;

    assert.equal(hierarchy.lock(folder, true), false);
    assert.equal(hierarchy.lock(block.uuid, false), false);
    access.grant("transforms");
    assert.equal(hierarchy.lock(folder, false), false);
    assert.deepEqual(commands, []);
  });

  test("refuses to transform or reshape a locked block", () => {
    const { document, addBlock, hierarchy } = createHierarchyFixture();
    const block = addBlock();
    hierarchy.lock(block.uuid, true);

    assert.equal(hierarchy.canTransform(block.uuid), false);
    assert.equal(hierarchy.transform(block.uuid, at(4)), false);
    assert.equal(hierarchy.reshape(block.uuid, { type: "plane" }), false);
    assert.deepEqual(document.tree.nodes.block(block.uuid)?.transform, at(0));

    hierarchy.lock(block.uuid, false);
    assert.equal(hierarchy.transform(block.uuid, at(4)), true);
  });

  test("keeps a locked node and its descendants where they are in the tree", () => {
    const { document, addBlock, hierarchy, commands } = createHierarchyFixture();
    const folder = hierarchy.createFolder("Folder", null);
    const target = hierarchy.createFolder("Target", null);
    assert.ok(folder !== null && target !== null);
    const block = addBlock({ parentId: folder });
    const free = addBlock();
    hierarchy.lock(folder, true);
    commands.length = 0;

    hierarchy.move(folder, target);
    hierarchy.moveAll([
      { id: block.uuid, parentId: null },
      { id: free.uuid, parentId: target }
    ]);

    assert.equal(document.tree.nodes.get(folder)?.parentId, null);
    assert.equal(document.tree.nodes.get(block.uuid)?.parentId, folder);
    assert.equal(document.tree.nodes.get(free.uuid)?.parentId, target);
    assert.equal(commands.length, 1);
  });

  test("locks a node moved into a locked folder", () => {
    const { addBlock, hierarchy } = createHierarchyFixture();
    const folder = hierarchy.createFolder("Folder", null);
    assert.ok(folder !== null);
    const block = addBlock();
    hierarchy.lock(folder, true);

    hierarchy.move(block.uuid, folder);

    assert.equal(hierarchy.isLocked(block.uuid), true);
  });

  test("refuses to delete a locked node, or a node along with a locked descendant", () => {
    const { document, addBlock, hierarchy } = createHierarchyFixture();
    const parent = addBlock();
    const child = addBlock({ parentId: parent.uuid });
    hierarchy.lock(child.uuid, true);

    assert.equal(hierarchy.remove(child.uuid, { withChildren: true }), false);
    assert.equal(hierarchy.remove(parent.uuid, { withChildren: true }), false);
    assert.equal(document.tree.nodes.size, 2);

    assert.equal(hierarchy.remove(parent.uuid, { withChildren: false }), true);
    assert.equal(document.tree.nodes.get(child.uuid)?.parentId, null);
    assert.equal(hierarchy.isLocked(child.uuid), true);
  });
});
