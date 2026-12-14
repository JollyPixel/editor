// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { hierarchyShortcuts } from "#src/features/hierarchy/hierarchyShortcuts.ts";
import { TabStore } from "#src/state/index.ts";
import { createHierarchyFixture } from "../../fixtures/hierarchy.ts";

// CONSTANTS
const kKey = new KeyboardEvent("keydown");

function setup() {
  const fixture = createHierarchyFixture();
  const tab = new TabStore();
  const shortcuts = hierarchyShortcuts({
    hierarchy: fixture.hierarchy,
    tree: fixture.document.tree,
    selection: fixture.selection,
    tab
  });

  return {
    ...fixture,
    tab,
    duplicate: () => shortcuts["edit.duplicate"](kKey),
    remove: () => shortcuts["edit.delete"](kKey)
  };
}

describe("hierarchyShortcuts", () => {
  test("duplicates the selected block with its children and selects the copy", () => {
    const { addBlock, selection, blocks, document, duplicate } = setup();
    const arm = addBlock({ name: "Arm" });
    addBlock({ name: "Hand", parentId: arm.uuid });
    selection.select(arm.uuid);

    assert.equal(duplicate(), true);

    const copyId = selection.selected;
    assert.ok(copyId !== null && copyId !== arm.uuid);
    assert.equal(blocks.get(copyId)?.name, "Arm Copy");
    assert.deepEqual(
      document.tree.nodes.listChildren(copyId).map((child) => child.name),
      ["Hand"]
    );
  });

  test("names a second copy apart from the first", () => {
    const { addBlock, selection, blocks, duplicate } = setup();
    const arm = addBlock({ name: "Arm" });

    selection.select(arm.uuid);
    duplicate();
    const first = selection.selected;
    selection.select(arm.uuid);
    duplicate();
    const second = selection.selected;

    assert.ok(first !== null && second !== null);
    assert.notEqual(blocks.get(second)?.name, blocks.get(first)?.name);
  });

  test("deletes the selected block with its children and clears the selection", () => {
    const { addBlock, selection, document, remove } = setup();
    const arm = addBlock({ name: "Arm" });
    const hand = addBlock({ name: "Hand", parentId: arm.uuid });
    selection.select(arm.uuid);

    assert.equal(remove(), true);

    assert.equal(document.tree.nodes.get(arm.uuid), undefined);
    assert.equal(document.tree.nodes.get(hand.uuid), undefined);
    assert.equal(selection.selected, null);
  });

  test("passes the keys on without a selection", () => {
    const { addBlock, duplicate, remove, blocks } = setup();
    addBlock({ name: "Arm" });

    assert.equal(duplicate(), false);
    assert.equal(remove(), false);
    assert.equal(Array.from(blocks.values()).length, 1);
  });

  test("passes the keys on outside the Texture tab", () => {
    const { addBlock, selection, tab, duplicate, remove, blocks } = setup();
    selection.select(addBlock({ name: "Arm" }).uuid);
    tab.activate("animate");

    assert.equal(duplicate(), false);
    assert.equal(remove(), false);
    assert.equal(Array.from(blocks.values()).length, 1);
  });

  test("passes the keys on without the hierarchy grant", () => {
    const { addBlock, selection, access, duplicate, remove, blocks } = setup();
    selection.select(addBlock({ name: "Arm" }).uuid);
    access.grant("transforms");

    assert.equal(duplicate(), false);
    assert.equal(remove(), false);
    assert.equal(Array.from(blocks.values()).length, 1);
  });
});
