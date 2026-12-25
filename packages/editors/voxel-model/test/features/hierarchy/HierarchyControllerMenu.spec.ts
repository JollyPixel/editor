// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { NO_MIRROR } from "../../fixtures/hierarchy.ts";
import { createHierarchyHarness } from "./hierarchyHarness.ts";

// CONSTANTS
const kCone = { type: "cone", sides: 8 } as const;

describe("HierarchyController.openMenu", () => {
  test("lists the actions of a block, a folder, the tree and none for a missing node", () => {
    const { addBlock, folder, labels } = createHierarchyHarness();

    assert.deepEqual(labels(addBlock().uuid), [
      "Add Child Block",
      "Rename",
      "Duplicate",
      "Lock",
      "-",
      "Shape",
      "Center Pivot",
      "Material",
      "-",
      "Focus",
      "Isolate",
      "Show All",
      "-",
      "Delete"
    ]);
    assert.deepEqual(labels(folder("Limbs")), [
      "Add Block",
      "Add Folder",
      "Rename",
      "Duplicate",
      "Lock",
      "-",
      "Apply Material",
      "-",
      "Focus",
      "Isolate",
      "Show All",
      "Expand All",
      "Collapse All",
      "-",
      "Delete"
    ]);
    assert.deepEqual(labels(null), [
      "Add Block",
      "Add Folder",
      "-",
      "Show All",
      "Expand All",
      "Collapse All"
    ]);
    assert.deepEqual(labels("missing"), []);
  });

  test("keeps materials and view actions without hierarchy rights or outside the Texture tab", () => {
    const { controller, access, calls, addBlock, enabled } = createHierarchyHarness();
    const { uuid } = addBlock();
    const { updates } = calls;

    access.grant("materials");
    assert.deepEqual([controller.writable, calls.updates], [false, updates + 1]);
    assert.deepEqual([enabled(uuid), enabled(null)], [["Material", "Focus", "Isolate"], []]);
    access.grant("hierarchy");
    assert.equal(controller.writable, true);
    assert.deepEqual(enabled(uuid, "material-menu"), ["Edit Material…"]);
    assert.deepEqual(enabled(uuid, "shape"), []);

    const other = createHierarchyHarness();
    const block = other.addBlock().uuid;
    other.tab.activate("material");
    assert.deepEqual([other.enabled(block), other.enabled(null)], [["Material", "Focus", "Isolate"], []]);
    assert.deepEqual(other.enabled(block, "shape"), []);
  });

  test("offers every shape but the block's own, and Center Pivot off the centre of mass", async() => {
    const { hierarchy, addBlock, enabled, choose, read } = createHierarchyHarness();
    const { uuid: box } = addBlock({ name: "Box" });
    const { uuid: cone } = addBlock({ name: "Cone", shape: kCone });

    assert.deepEqual(enabled(box, "shape"), ["Plane", "Cylinder", "Cone", "Torus"]);
    assert.deepEqual([box, cone].map((id) => enabled(id).includes("Center Pivot")), [false, true]);

    await choose(box, "torus");
    assert.equal(read(box).shape.type, "torus");
    await choose(cone, "center-pivot");
    assert.equal(hierarchy.canCenterPivot(cone), false);
  });

  test("locks a folder, freezing the blocks under it until unlocked", async() => {
    const { hierarchy, addBlock, folder, labels, enabled, choose } = createHierarchyHarness();
    const id = folder("Limbs");
    const { uuid } = addBlock({ parentId: id });

    await choose(id, "lock");
    assert.equal(hierarchy.isLocked(uuid), true);
    assert.equal(labels(id).includes("Unlock"), true);
    assert.equal(enabled(id).includes("Delete"), false);
    assert.deepEqual(
      enabled(uuid).filter((label) => ["Lock", "Shape", "Center Pivot", "Delete"].includes(label)),
      []
    );

    await choose(id, "unlock");
    assert.equal(hierarchy.isLocked(uuid), false);
  });
});

describe("HierarchyController.openMenu run", () => {
  test("adds under the row or tree it was opened on, whatever is selected", async() => {
    const { hierarchy, folder, choose, addSelected, shape } = createHierarchyHarness({
      name: { name: "Arm", choice: "cone" }
    });
    addSelected("Body");
    const limbs = folder("Limbs");

    await choose(limbs, "add-block");
    await choose(limbs, "add-folder");
    await choose(null, "add-block");

    assert.deepEqual(shape(), ["Body", ["Limbs", ["Arm", "Arm"]], "Arm"]);
    assert.deepEqual(
      hierarchy.nodes()[1].children.map((child) => [child.kind, child.shape]),
      [["block", kCone], ["folder", null]]
    );
  });

  test("renames, duplicates, deletes or edits the row it was opened on, not the selection", async() => {
    const { controller, calls, selection, addBlock, addSelected, choose, shape } = createHierarchyHarness({
      duplicate: {
        name: "Left Arm",
        includeChildren: false,
        mirrorAxes: NO_MIRROR
      },
      delete: { deleteChildren: true }
    });
    const { uuid } = addBlock({ name: "Arm" });
    const leg = addSelected("Leg");

    await choose(uuid, "rename");
    assert.deepEqual([calls.renamed, selection.selected], [[uuid], leg]);
    await choose(uuid, "material");
    assert.deepEqual([calls.materialShown, controller.selected, selection.selected], [1, [uuid], uuid]);
    selection.select(leg);
    await choose(uuid, "duplicate");
    assert.deepEqual(shape(), ["Arm", "Left Arm", "Leg"]);
    selection.select(leg);
    await choose(uuid, "delete");
    assert.deepEqual(shape(), ["Left Arm", "Leg"]);
  });

  test("does nothing for a removed node, or an action the menu did not list", async() => {
    const { controller, calls, document, addSelected, choose } = createHierarchyHarness();
    const id = addSelected("Body");
    const menu = controller.openMenu(id);

    await choose(null, "delete");
    await choose(id, "unknown");
    document.remove(id);
    await menu.run("delete", { x: 0, y: 0 });

    assert.deepEqual([calls.delete, calls.renamed], [[], []]);
  });

  test("isolates a block with its children, then shows everything again", async() => {
    const { addBlock, choose, enabled } = createHierarchyHarness();
    const arm = addBlock();
    const blocks = [arm, addBlock({ parentId: arm.uuid }), addBlock()];

    await choose(arm.uuid, "isolate");
    assert.deepEqual(blocks.map(({ visible }) => visible), [true, true, false]);
    assert.equal(enabled(null).includes("Show All"), true);
    await choose(null, "show-all");
    assert.deepEqual(blocks.map(({ visible }) => visible), [true, true, true]);
  });

  test("frames a folder's blocks, and collapses and expands its whole subtree", async() => {
    const { controller, calls, addBlock, folder, choose } = createHierarchyHarness();
    const limbs = folder("Limbs");
    const arm = addBlock({ parentId: limbs });
    const hand = addBlock({ parentId: arm.uuid });
    addBlock();

    await choose(limbs, "focus");
    assert.deepEqual(calls.framed, [[arm.uuid, hand.uuid]]);
    await choose(limbs, "collapse-all");
    assert.deepEqual(controller.expanded, []);
    await choose(limbs, "expand-all");
    assert.deepEqual([...controller.expanded].sort(), [limbs, arm.uuid].sort());
  });
});

describe("HierarchyController Material submenu", () => {
  function createMaterials() {
    const harness = createHierarchyHarness();
    const metal = harness.document.addMaterial({ name: "Metal" });
    assert.ok(metal !== null);

    return {
      ...harness,
      metal,
      materialsOf: (...ids: string[]) => ids.map((id) => harness.read(id).materialId ?? null)
    };
  }

  test("lists the library, the block's own material disabled", () => {
    const { document, addBlock, labels, enabled, metal } = createMaterials();
    document.addMaterial({ name: "Glass" });
    const { uuid } = addBlock({ materialId: metal });

    assert.deepEqual(labels(uuid, "material-menu"), [
      "Edit Material…",
      "-",
      "None",
      "Metal",
      "Glass",
      "-",
      "New Material",
      "-",
      "Copy Material",
      "Paste Material"
    ]);
    assert.deepEqual(
      enabled(uuid, "material-menu"),
      ["Edit Material…", "None", "Glass", "New Material", "Copy Material"]
    );
  });

  test("assigns to a block, or every block under a folder, as one Material step", async() => {
    const { calls, history, selection, addBlock, folder, choose, metal, materialsOf } = createMaterials();
    const parentId = folder("Limbs");
    const { uuid: arm } = addBlock({ parentId });
    const { uuid: hand } = addBlock({ parentId: arm });
    const { uuid: body } = addBlock();

    await choose(body, `assign:${metal}`);
    assert.deepEqual(materialsOf(body), [metal]);
    assert.deepEqual([calls.materialShown, selection.selected], [1, body]);
    history.undo("material");
    assert.deepEqual(materialsOf(body), [null]);

    await choose(parentId, `assign:${metal}`);
    assert.deepEqual(materialsOf(arm, hand, body), [metal, metal, null]);
    assert.equal(history.state("material").undoLabel, "Set Metal on 2 blocks");
    await choose(parentId, "unassign");
    assert.equal(history.state("material").undoLabel, "Set no material on 2 blocks");
    history.undo("material");
    history.undo("material");
    assert.deepEqual(materialsOf(arm, hand), [null, null]);
  });

  test("pastes the material copied from another block, and creates one from a preset", async() => {
    const { document, access, history, addBlock, choose, metal, materialsOf } = createMaterials();
    const { uuid: source } = addBlock({ materialId: metal });
    const { uuid: target } = addBlock();

    await choose(source, "copy-material");
    access.grant("hierarchy");
    await choose(target, "paste-material");
    assert.deepEqual(materialsOf(target), [null], "the role may not edit materials");
    access.grant("hierarchy", "materials");
    await choose(target, "paste-material");
    assert.deepEqual(materialsOf(target), [metal]);

    await choose(target, "preset:glass");
    const [, glass] = document.tree.materials.materials();
    assert.equal(glass.name, "Glass");
    assert.deepEqual(materialsOf(target), [glass.id]);
    history.undo("material");
    assert.equal(document.tree.materials.material(glass.id), undefined);
    assert.deepEqual(materialsOf(target), [metal]);
  });
});
