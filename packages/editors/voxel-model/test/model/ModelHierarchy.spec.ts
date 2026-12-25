// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { HierarchyNode } from "#src/model/index.ts";
import { at } from "../fixtures/blocks.ts";
import {
  NO_MIRROR,
  createHierarchyFixture
} from "../fixtures/hierarchy.ts";

function flatten(
  nodes: readonly HierarchyNode[]
): HierarchyNode[] {
  return nodes.flatMap((node) => [node, ...flatten(node.children)]);
}

describe("ModelHierarchy.nodes", () => {
  test("lists named or labelled nodes in document order under their folder or block", () => {
    const { document, addBlock, hierarchy, folder, shape } = createHierarchyFixture();
    const body = addBlock({ name: "Body" });
    const head = addBlock({ name: "Head", parentId: body.uuid });
    addBlock({ name: "Hat", parentId: head.uuid });
    folder("Inner", folder("Outer", body.uuid));
    document.addFolder({ name: "" });
    document.addBlock({ name: "" });

    assert.deepEqual(shape(), [
      ["Body", [["Head", ["Hat"]], ["Outer", ["Inner"]]]],
      "Folder",
      "Block"
    ]);
    assert.deepEqual(hierarchy.nodes().map(({ kind }) => kind), ["block", "folder", "block"]);
  });

  test("carries a block's material, and none for a folder", () => {
    const { document, addBlock, hierarchy, folder } = createHierarchyFixture();
    const materialId = document.addMaterial({ name: "Metal" }) ?? undefined;
    addBlock();
    addBlock({ materialId });
    folder("Limbs");

    assert.deepEqual(
      hierarchy.nodes().map(({ material }) => material?.id ?? null),
      [null, materialId, null]
    );
  });

  test("flags every block sharing a name with a sibling block, and refuses a new clash", () => {
    const { addBlock, hierarchy, folder } = createHierarchyFixture();
    const { uuid: parentId } = addBlock({ name: "Body" });
    const first = addBlock({ name: "Arm", parentId });
    const limbs = folder("Leg", parentId);
    const second = addBlock({ name: "arm", parentId: limbs });
    const leg = addBlock({ name: "Leg", parentId });
    addBlock({ name: "Arm" });

    assert.deepEqual(
      flatten(hierarchy.nodes()).flatMap(({ id, nameClash }) => (nameClash ? [[id, nameClash]] : [])),
      [
        [first.uuid, "Another block in \"Body\" is named \"Arm\""],
        [second.uuid, "Another block in \"Body\" is named \"arm\""]
      ]
    );
    assert.equal(hierarchy.renameError(leg.uuid, "arm"), "\"Body\" already has a block named \"arm\"");
    assert.equal(hierarchy.renameError(leg.uuid, "LEG"), null);
    assert.equal(hierarchy.renameError(limbs, "Arm"), null);
    assert.equal(hierarchy.blockNameError("Body", null), "A root block is already named \"Body\"");
  });
});

describe("ModelHierarchy access", () => {
  test("sends no node command without hierarchy rights, and mirrors only with transform rights", () => {
    const { access, addBlock, actions, hierarchy, folder } = createHierarchyFixture();
    const { uuid: arm } = addBlock({ name: "Arm" });
    const legs = folder("Legs");
    const copy = { name: "Copy", includeChildren: false, mirrorAxes: NO_MIRROR };

    access.grant("transforms");
    assert.equal(hierarchy.createBlock("Head", null), null);
    assert.equal(hierarchy.createFolder("Props", null), null);
    assert.equal(hierarchy.duplicate(arm, copy), null);
    assert.equal(hierarchy.remove(arm, { withChildren: true }), false);
    assert.equal(hierarchy.lock(arm, true), false);
    hierarchy.rename(arm, "Wing");
    hierarchy.move(arm, legs);
    hierarchy.moveAll([{ id: arm, parentId: legs }]);
    assert.deepEqual(actions(), []);

    access.grant("hierarchy");
    assert.equal(hierarchy.duplicate(arm, { ...copy, mirrorAxes: { ...NO_MIRROR, x: true } }), null);
    assert.deepEqual(actions(), []);
    hierarchy.rename(arm, "Wing");
    hierarchy.rename(legs, "Limbs");
    assert.deepEqual(actions(), ["node-renamed", "node-renamed"]);
    assert.deepEqual(hierarchy.nodes().map(({ name }) => name), ["Wing", "Limbs"]);
  });
});

describe("ModelHierarchy.lock", () => {
  test("locks a folder with everything under or moved into it, once, and unlocks it again", () => {
    const { addBlock, hierarchy, folder, actions } = createHierarchyFixture();
    const id = folder("Folder");
    const { uuid: block } = addBlock({ parentId: id });
    const { uuid: child } = addBlock({ parentId: block });
    const { uuid: other } = addBlock();
    function locked() {
      return [id, block, child, other].map((node) => hierarchy.isLocked(node));
    }
    actions();

    assert.equal(hierarchy.lock(id, true), true);
    assert.equal(hierarchy.lock(id, true), false);
    assert.equal(hierarchy.lock(block, false), false);
    assert.equal(hierarchy.lock("missing", true), false);
    assert.deepEqual(locked(), [true, true, true, false]);
    hierarchy.move(other, id);
    assert.deepEqual(locked(), [true, true, true, true]);

    assert.equal(hierarchy.lock(id, false), true);
    assert.deepEqual(locked(), [false, false, false, false]);
    assert.deepEqual(actions(), ["node-lock-changed", "node-moved", "node-lock-changed"]);
  });

  test("refuses to transform or reshape a locked block", () => {
    const { addBlock, hierarchy, read } = createHierarchyFixture();
    const { uuid } = addBlock();

    hierarchy.lock(uuid, true);
    assert.equal(hierarchy.canTransform(uuid), false);
    assert.equal(hierarchy.transform(uuid, at(4)), false);
    assert.equal(hierarchy.reshape(uuid, { type: "plane" }), false);
    assert.deepEqual(read(uuid).transform, at(0));

    hierarchy.lock(uuid, false);
    assert.equal(hierarchy.transform(uuid, at(4)), true);
  });

  test("keeps a locked node and its descendants where they are in the tree", () => {
    const { addBlock, hierarchy, folder, shape, actions } = createHierarchyFixture();
    const locked = folder("Locked");
    const target = folder("Target");
    const block = addBlock({ name: "Block", parentId: locked });
    const free = addBlock({ name: "Free" });
    hierarchy.lock(locked, true);
    actions();

    hierarchy.move(locked, target);
    hierarchy.moveAll([
      { id: block.uuid, parentId: null },
      { id: free.uuid, parentId: target }
    ]);

    assert.deepEqual(shape(), [["Locked", ["Block"]], ["Target", ["Free"]]]);
    assert.deepEqual(actions(), ["node-moved"]);
  });

  test("refuses to delete a locked node, or a node along with a locked descendant", () => {
    const { document, addBlock, hierarchy } = createHierarchyFixture();
    const { uuid: parent } = addBlock();
    const { uuid: child } = addBlock({ parentId: parent });
    hierarchy.lock(child, true);

    assert.equal(hierarchy.remove(child, { withChildren: true }), false);
    assert.equal(hierarchy.remove(parent, { withChildren: true }), false);
    assert.equal(document.tree.nodes.size, 2);

    assert.equal(hierarchy.remove(parent, { withChildren: false }), true);
    assert.equal(document.tree.nodes.get(child)?.parentId, null);
    assert.equal(hierarchy.isLocked(child), true);
  });
});
