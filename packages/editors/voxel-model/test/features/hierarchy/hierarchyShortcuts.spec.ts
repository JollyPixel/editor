// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { hierarchyShortcuts } from "#src/features/hierarchy/hierarchyShortcuts.ts";
import { TabStore } from "#src/state/index.ts";
import { createHierarchyFixture } from "../../fixtures/hierarchy.ts";

function setup() {
  const fixture = createHierarchyFixture();
  const tab = new TabStore();
  const shortcuts = hierarchyShortcuts({
    ...fixture,
    tree: fixture.document.tree,
    tab
  });
  const key = new KeyboardEvent("keydown");
  const arm = fixture.addBlock({ name: "Arm" }).uuid;
  fixture.addBlock({ name: "Hand", parentId: arm });
  fixture.selection.select(arm);

  return {
    ...fixture,
    arm,
    tab,
    duplicate: () => shortcuts["edit.duplicate"](key),
    remove: () => shortcuts["edit.delete"](key)
  };
}

describe("hierarchyShortcuts", () => {
  test("duplicates the selected block with its children under a free name and selects the copy", () => {
    const { selection, arm, read, duplicate, shape } = setup();

    assert.equal(duplicate(), true);
    assert.ok(selection.selected !== null);
    assert.equal(read(selection.selected).name, "Arm Copy");
    selection.select(arm);
    assert.equal(duplicate(), true);

    assert.deepEqual(shape(), [["Arm", ["Hand"]], ["Arm Copy 2", ["Hand"]], ["Arm Copy", ["Hand"]]]);
  });

  test("deletes the selected block with its children and clears the selection, unless it is locked", () => {
    const { selection, hierarchy, arm, remove, shape } = setup();

    hierarchy.lock(arm, true);
    assert.deepEqual([remove(), selection.selected], [false, arm]);
    hierarchy.lock(arm, false);
    assert.deepEqual([remove(), selection.selected], [true, null]);
    assert.deepEqual(shape(), []);
  });

  test("passes the keys on without a selection, the Texture tab or the hierarchy grant", () => {
    const blockers: ((fixture: ReturnType<typeof setup>) => void)[] = [
      ({ selection }) => selection.select(null),
      ({ tab }) => tab.activate("animate"),
      ({ access }) => access.grant("transforms")
    ];

    for (const block of blockers) {
      const fixture = setup();
      block(fixture);
      assert.deepEqual([fixture.duplicate(), fixture.remove()], [false, false], String(block));
      assert.deepEqual(fixture.shape(), [["Arm", ["Hand"]]], String(block));
    }
  });
});
