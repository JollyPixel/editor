// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  PeerMarks,
  type JollyReparentDetail
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { createHierarchyFixture } from "../../fixtures/hierarchy.ts";
import { BOB } from "../../fixtures/peers.ts";
import { createHierarchyHarness } from "./hierarchyHarness.ts";

function createTree(
  fixture = createHierarchyFixture()
) {
  const harness = createHierarchyHarness({}, fixture);
  const { controller } = harness;

  return {
    ...harness,
    show: (id: string, visible: boolean) => controller.handleToggleVisible(
      new CustomEvent("jolly-toggle-visible", { detail: { id, visible } })
    ),
    lock: (id: string, locked: boolean) => controller.handleToggleLock(
      new CustomEvent("jolly-toggle-lock", { detail: { id, locked } })
    ),
    drop: (
      movedIds: string[],
      targetId: string,
      where: JollyReparentDetail["where"]
    ) => controller.handleReparent(
      new CustomEvent("jolly-reparent", { detail: { movedIds, targetId, where } })
    )
  };
}

describe("HierarchyController tree", () => {
  test("shows and expands the nodes of a document loaded before attaching, with its peers", () => {
    const fixture = createHierarchyFixture();
    const parentId = fixture.folder("Limbs");
    const { uuid } = fixture.addBlock({ name: "Arm", parentId });
    const { controller, presence } = createTree(fixture);

    assert.deepEqual(controller.expanded, [parentId]);
    presence.blockSelections = new PeerMarks([[BOB, uuid]]);
    const [folder] = controller.nodes;
    assert.equal(folder.label, "Limbs");
    assert.deepEqual(folder.children?.map(({ label, badges }) => [label, badges]), [
      ["Arm", [{ color: "#ff0000", title: "Bob" }]]
    ]);
  });

  test("edits only in Texture, redrawing when the tab changes", () => {
    const { controller, tab, calls, addSelected } = createTree();
    assert.equal(controller.showsGeometry, false);
    addSelected("Body");

    for (const [active, editable] of [["animate", false], ["material", false], ["texture", true]] as const) {
      const { updates } = calls;
      tab.activate(active);
      assert.deepEqual(
        [controller.editable, controller.showsGeometry, calls.updates],
        [editable, editable, updates + 1],
        active
      );
    }
  });

  test("selects a clicked block, and no block for a folder", () => {
    const { controller, selection, addBlock, folder } = createTree();
    const { uuid } = addBlock();
    const limbs = folder("Limbs");

    for (const [id, block] of [[uuid, uuid], [limbs, null]] as const) {
      controller.handleSelect(new CustomEvent("jolly-select", { detail: { selected: [id], id } }));
      assert.deepEqual([controller.selected, selection.selected], [[id], block]);
    }
  });

  test("activating toggles a folder and leaves a block as it is", () => {
    const { controller, addBlock, folder } = createTree();
    const parentId = folder("Limbs");
    const { uuid } = addBlock({ parentId });
    addBlock({ parentId: uuid });
    assert.deepEqual(controller.expanded, [parentId, uuid]);

    for (const id of [parentId, uuid]) {
      controller.handleActivate(new CustomEvent("jolly-activate", { detail: { id, shiftKey: false } }));
    }

    assert.deepEqual(controller.expanded, [uuid]);
  });

  test("hides a block without its children, and a folder with every block under it", () => {
    const { controller, addBlock, folder, show } = createTree();
    const outer = folder("Outer");
    const hand = addBlock({ parentId: folder("Inner", outer) });
    const finger = addBlock({ parentId: hand.uuid });
    function visible() {
      const [row] = controller.nodes;

      return [hand.visible, finger.visible, row.visible, row.children?.[0].visible];
    }

    show(hand.uuid, false);
    assert.deepEqual(visible(), [false, true, true, true]);
    show(outer, false);
    assert.deepEqual(visible(), [false, false, false, false]);
    show(finger.uuid, true);
    assert.deepEqual(visible(), [false, true, true, true]);
    show(outer, true);
    assert.deepEqual(visible(), [true, true, true, true]);
  });

  test("keeps the drop position among siblings and in another parent", () => {
    const { addBlock, drop, shape } = createTree();
    const [a, b, c] = ["A", "B", "C"].map((name) => addBlock({ name }).uuid);

    drop([c], a, "above");
    assert.deepEqual(shape(), ["C", "A", "B"]);
    drop([c, a], b, "below");
    assert.deepEqual(shape(), ["B", "C", "A"]);

    const { uuid: head } = addBlock({ name: "Head", parentId: b });
    addBlock({ name: "Tail", parentId: b });
    drop([a], head, "below");
    assert.deepEqual(shape(), [["B", ["Head", "A", "Tail"]], "C"]);
  });

  test("locks a row with the rows under it and keeps them out of a drop", () => {
    const { controller, hierarchy, addBlock, lock, drop, shape } = createTree();
    const { uuid: body } = addBlock({ name: "Body" });
    const { uuid: arm } = addBlock({ name: "Arm", parentId: body });
    const { uuid: tail } = addBlock({ name: "Tail" });

    lock(body, true);
    const [bodyRow, tailRow] = controller.nodes;
    assert.deepEqual(
      [bodyRow.locked, bodyRow.children?.[0].locked, tailRow.locked],
      [true, "inherited", false]
    );
    drop([arm], tail, "inside");
    assert.deepEqual(shape(), [["Body", ["Arm"]], "Tail"]);

    lock(arm, false);
    assert.equal(hierarchy.isLocked(arm), true);
    lock(body, false);
    assert.equal(hierarchy.isLocked(arm), false);
  });
});
