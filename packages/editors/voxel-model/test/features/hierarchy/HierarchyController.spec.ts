// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BLOCK_SHAPE_OPTIONS } from "#src/shared/blockShapes.ts";
import { NO_MIRROR } from "../../fixtures/hierarchy.ts";
import { createHierarchyHarness } from "./hierarchyHarness.ts";

describe("HierarchyController.addBlock", () => {
  test("adds the picked shape under the selected block, selects it, and offers it next time", async() => {
    const { controller, calls, hierarchy, addSelected, shape } = createHierarchyHarness({
      name: { name: "Arm", choice: "plane" }
    });
    addSelected("Body");

    await controller.addBlock();
    const [{ validate, ...context }] = calls.name;
    assert.deepEqual(context, {
      heading: "New Block",
      fieldLabel: "Block name",
      defaultName: "Block",
      choice: {
        label: "Shape",
        options: BLOCK_SHAPE_OPTIONS,
        value: "box"
      }
    });
    assert.deepEqual(shape(), [["Body", ["Arm"]]]);
    const [arm] = hierarchy.nodes()[0].children;
    assert.deepEqual(arm.shape, { type: "plane" });
    assert.deepEqual(controller.selected, [arm.id]);
    assert.equal(validate?.("arm"), "\"Body\" already has a block named \"arm\"");
    assert.equal(validate?.("Body"), null);

    await controller.addBlock();
    assert.equal(calls.name[1].choice?.value, "plane");
  });

  test("prefills a free name at the root, and adds nothing when dismissed", async() => {
    const { controller, calls, addBlock, shape } = createHierarchyHarness();
    addBlock({ name: "Block" });

    await controller.addBlock();
    await controller.addFolder();

    assert.equal(calls.name[0].defaultName, "Block 2");
    assert.deepEqual(shape(), ["Block"]);
  });
});

describe("HierarchyController.addFolder", () => {
  test("adds under the selected item without refusing any name", async() => {
    const { controller, calls, hierarchy, addSelected, shape } = createHierarchyHarness({
      name: { name: "Limbs" }
    });
    addSelected("Body");

    await controller.addFolder();

    assert.deepEqual(calls.name, [{
      heading: "New Folder",
      fieldLabel: "Folder name",
      defaultName: "Folder"
    }]);
    assert.deepEqual(shape(), [["Body", ["Limbs"]]]);
    assert.equal(hierarchy.nodes()[0].children[0].kind, "folder");
  });
});

describe("HierarchyController rename", () => {
  test("renames a row, refusing a block name a sibling block has, never a folder name", () => {
    const { controller, addBlock, folder, shape } = createHierarchyHarness();
    const { uuid: id } = addBlock({ name: "Arm" });
    addBlock({ name: "Leg" });
    const limbs = folder("Limbs");

    assert.equal(controller.validateRename({ id, name: "LEG" }), "A root block is already named \"LEG\"");
    assert.equal(controller.validateRename({ id, name: "Hand" }), null);
    assert.equal(controller.validateRename({ id: limbs, name: "Leg" }), null);

    controller.handleRename(new CustomEvent("jolly-rename", { detail: { id, name: "Hand" } }));
    assert.deepEqual(shape(), ["Hand", "Leg", "Limbs"]);
  });
});

describe("HierarchyController.duplicateSelected", () => {
  test("selects and expands the copy of a subtree", async() => {
    const { controller, calls, selection, addBlock, addSelected, shape } = createHierarchyHarness({
      duplicate: {
        name: "Body Copy",
        includeChildren: true,
        mirrorAxes: NO_MIRROR
      }
    });
    const parentId = addSelected("Body");
    addBlock({ name: "Arm", parentId });

    await controller.duplicateSelected();

    const [{ validate, ...context }] = calls.duplicate;
    assert.deepEqual(context, { defaultName: "Body Copy", hasChildren: true });
    assert.equal(validate?.("body"), "A root block is already named \"body\"");
    assert.deepEqual(shape(), [["Body", ["Arm"]], ["Body Copy", ["Arm"]]]);
    const [copyId] = controller.selected;
    assert.notEqual(copyId, parentId);
    assert.equal(selection.selected, copyId);
    assert.ok(controller.expanded.includes(copyId));
  });

  test("opens no dialog without a selection, and copies nothing when it is dismissed", async() => {
    const { controller, calls, addSelected, shape } = createHierarchyHarness();
    await controller.duplicateSelected();
    await controller.deleteSelected();
    assert.deepEqual([calls.duplicate, calls.delete], [[], []]);

    addSelected("Body");
    await controller.duplicateSelected();
    assert.deepEqual([calls.duplicate.length, shape()], [1, ["Body"]]);
  });
});

describe("HierarchyController.deleteSelected", () => {
  test("deletes the children, keeps them or does nothing, as the dialog answers", async() => {
    for (const [answer, left] of [
      [null, [["Body", ["Arm"]]]],
      [{ deleteChildren: false }, ["Arm"]],
      [{ deleteChildren: true }, []]
    ] as const) {
      const { controller, calls, selection, addBlock, addSelected, shape } = createHierarchyHarness({
        delete: answer
      });
      const parentId = addSelected("Body");
      addBlock({ name: "Arm", parentId });

      await controller.deleteSelected();

      assert.deepEqual(calls.delete, [{ heading: "Delete Block", hasChildren: true }]);
      assert.deepEqual(shape(), left);
      assert.equal(selection.selected, answer === null ? parentId : null);
    }
  });

  test("does not offer to delete children that hold a lock", async() => {
    const { controller, calls, hierarchy, addBlock, addSelected } = createHierarchyHarness();
    const parentId = addSelected("Body");
    hierarchy.lock(addBlock({ parentId }).uuid, true);

    await controller.deleteSelected();

    assert.deepEqual(calls.delete, [{ heading: "Delete Block", hasChildren: false }]);
  });
});
