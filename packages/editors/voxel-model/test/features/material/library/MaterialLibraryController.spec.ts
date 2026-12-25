// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PeerMarks } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { usageRowId } from "#src/features/material/library/usageRows.ts";
import {
  GLASS_SURFACE,
  createMaterialHarness,
  preset
} from "../materialHarness.ts";
import { BOB } from "../../../fixtures/peers.ts";

describe("MaterialLibraryController state", () => {
  test("lists each material with its peers, its use count and the blocks using it", () => {
    const { controller, presence, addBlock, addMaterial, glass, metal } = createMaterialHarness();
    const arm = addBlock({ name: "Arm", materialId: glass });
    addBlock({ name: "Bare" });
    const leg = addBlock({ name: "Leg", materialId: glass });
    const badges = [{ color: "#ff0000", title: "Bob" }];
    presence.materialEdits = new PeerMarks([[BOB, glass]]);
    presence.blockSelections = new PeerMarks([[BOB, leg.uuid]]);
    const steel = addMaterial("Steel");

    const { nodes } = controller.state;
    assert.deepEqual(nodes.map(({ id, detail }) => [id, detail]), [[glass, "2"], [metal, "0"], [steel, "0"]]);
    assert.deepEqual(nodes[0].badges, badges);
    assert.deepEqual(nodes[0].children, [
      { id: usageRowId(arm.uuid), label: "Arm", renamable: false },
      { id: usageRowId(leg.uuid), label: "Leg", renamable: false, badges }
    ]);
  });

  test("lists and moves materials an asset keeps in folders as one flat list", () => {
    const { document, selection, addBlock, addMaterial, drop, ...harness } = createMaterialHarness();
    const { controller, glass, metal } = harness;
    const parentId = document.addMaterialFolder({ name: "Metals" });
    const steel = addMaterial("Steel", { parentId });

    selection.select(addBlock({ materialId: steel }).uuid);
    assert.deepEqual(controller.state.nodes.map(({ id }) => id), [glass, metal, steel]);
    assert.deepEqual([controller.state.expanded, controller.state.editedId], [[steel], steel]);

    drop(glass, steel, "below");
    assert.equal(document.tree.materials.get(glass)?.parentId, parentId);
  });

  test("rebuilds on every change it shows, and stays the same across previews", () => {
    const { document, controller, surface, addBlock, glass } = createMaterialHarness();
    const block = addBlock();
    controller.select(glass);
    const before = controller.state;

    surface.preview({ metalness: 0.5 });
    assert.equal(controller.state, before);
    document.assignMaterial(block.uuid, glass);
    assert.equal(controller.state.nodes[0].detail, "1");
    document.applyRemote({ action: "material-renamed", id: glass, name: "Window" });
    assert.equal(controller.state.nodes[0].label, "Window");
  });

  test("stops editing a material deleted by any writer, and a model that is replaced", () => {
    const { document, controller, surface, materialFocus, addBlock, glass, metal } = createMaterialHarness();
    const block = addBlock({ materialId: glass });
    controller.select(glass);
    assert.equal(materialFocus.edited, glass);

    document.applyRemote({ action: "material-removed", id: glass });
    assert.deepEqual([controller.state.selectedId, materialFocus.edited], [null, null]);
    assert.deepEqual([surface.edited, block.surface], [null, null]);

    controller.select(metal);
    controller.handleActivate(new CustomEvent("jolly-activate", { detail: { id: metal, shiftKey: false } }));
    document.load({ nodes: [], materials: [], animationSets: [], referenceImage: null });
    assert.deepEqual([materialFocus.edited, controller.state.expanded], [null, []]);
  });
});

describe("MaterialLibraryController selected block", () => {
  test("edits and highlights the material of the selected block, and keeps it for a bare one", () => {
    const { document, controller, selection, addBlock, glass, metal } = createMaterialHarness();
    const arm = addBlock({ name: "Arm", materialId: glass });
    const leg = addBlock({ name: "Leg" });
    const armRow = usageRowId(arm.uuid);
    function shown() {
      const { block, selectedId, editedId } = controller.state;

      return [block, selectedId, editedId];
    }

    selection.select(arm.uuid);
    assert.deepEqual(shown(), [{ name: "Arm", materialId: glass }, armRow, glass]);
    controller.select(metal);
    assert.deepEqual(shown().slice(1), [metal, metal]);
    controller.select(glass);
    assert.deepEqual(shown().slice(1), [armRow, glass]);
    controller.assign(null);
    assert.deepEqual(shown().slice(1), [glass, glass], "taken off the block");

    selection.select(leg.uuid);
    assert.deepEqual(shown(), [{ name: "Leg", materialId: null }, glass, glass]);
    document.assignMaterial(leg.uuid, metal);
    assert.deepEqual(shown().slice(1), [usageRowId(leg.uuid), metal], "given by any writer");
    assert.ok(controller.state.expanded.includes(metal));
    selection.select(null);
    assert.deepEqual(shown(), [null, metal, metal]);
  });

  test("selects the block of a clicked row", () => {
    const { controller, selection, addBlock, glass } = createMaterialHarness();
    const arm = addBlock({ materialId: glass });
    const id = usageRowId(arm.uuid);

    controller.handleSelect(new CustomEvent("jolly-select", { detail: { selected: [id], id } }));

    assert.equal(selection.selected, arm.uuid);
    assert.deepEqual([controller.state.selectedId, controller.state.editedId], [id, glass]);
  });

  test("assigns and clears its material once, and opens a material without applying it", () => {
    const { controller, selection, addBlock, glass, actions } = createMaterialHarness();
    addBlock({ materialId: glass });
    const block = addBlock();
    selection.select(block.uuid);
    actions.length = 0;

    controller.handleActivate(new CustomEvent("jolly-activate", { detail: { id: glass, shiftKey: false } }));
    assert.ok(controller.state.expanded.includes(glass));
    assert.deepEqual(actions, []);

    controller.assign(glass);
    assert.deepEqual(block.surface, GLASS_SURFACE);
    controller.assign(glass);
    controller.assign(null);
    assert.equal(block.surface, null);
    assert.deepEqual(actions, ["node-material-changed", "node-material-changed"]);
  });

  test("keeps an open preview when its material is already shown", () => {
    const { controller, surface, selection, previews, addBlock, glass } = createMaterialHarness();
    const block = addBlock({ materialId: glass });
    controller.select(glass);
    surface.preview({ metalness: 0.5 });

    selection.select(block.uuid);

    assert.deepEqual(previews.layer(glass, null), { metalness: 0.5 });
  });
});

describe("MaterialLibraryController edits", () => {
  test("hands a created or duplicated material to a selected block without one", () => {
    const { document, controller, selection, addBlock, names, stored, glass } = createMaterialHarness();
    function edited(
      materialId?: string
    ) {
      const block = addBlock({ materialId });
      selection.select(block.uuid);

      return () => [controller.state.editedId, document.tree.nodes.block(block.uuid)?.materialId];
    }

    const created = edited();
    controller.create(preset("glass"));
    const [id] = created();
    assert.ok(id && id !== glass);
    assert.deepEqual(created(), [id, id]);

    const duplicated = edited();
    controller.duplicate(glass);
    const [copy] = duplicated();
    assert.ok(copy);
    assert.deepEqual(duplicated(), [copy, copy]);
    assert.deepEqual(stored(copy), GLASS_SURFACE);
    assert.deepEqual(names(), ["Glass", "Glass Copy", "Metal", "Glass"]);

    const dressed = edited(glass);
    controller.create(preset("metal"));
    assert.equal(dressed()[1], glass);
  });

  test("renames to a trimmed new name only", () => {
    const { controller, names, actions, glass } = createMaterialHarness();

    for (const name of [" Window ", "Window", "  "]) {
      controller.rename(glass, name);
    }

    assert.deepEqual(names(), ["Window", "Metal"]);
    assert.deepEqual(actions, ["material-renamed"]);
  });

  test("pastes a new copy of a material into another model each time", () => {
    const source = createMaterialHarness();
    const { document, controller, names, stored, glass } = createMaterialHarness();
    document.renameMaterial(glass, "Window");
    const text = source.controller.copy(source.glass);
    assert.ok(text !== null);

    assert.equal(controller.paste(text), true);
    const first = controller.state.editedId;
    assert.equal(controller.paste(text), true);
    const second = controller.state.editedId;
    assert.equal(controller.paste("Glass"), false);

    assert.ok(second);
    assert.equal(new Set([source.glass, first, second]).size, 3);
    assert.deepEqual(names(), ["Window", "Metal", "Glass", "Glass"]);
    assert.deepEqual(stored(second), GLASS_SURFACE);
  });

  test("asks before deleting a material blocks use and deletes an unused one at once", async() => {
    const { controller, prompts, answers, addBlock, names, glass, metal } = createMaterialHarness();
    const block = addBlock({ materialId: glass });
    addBlock({ materialId: glass });

    await controller.remove(glass);
    await controller.remove(metal);
    assert.deepEqual(names(), ["Glass"]);
    assert.deepEqual(prompts, [["delete", {
      heading: "Delete Material",
      hasChildren: false,
      message: "Glass is used by 2 blocks. They will have no material."
    }]]);

    answers.delete = { deleteChildren: false };
    await controller.remove(glass);
    assert.deepEqual([names(), block.surface], [[], null]);
  });

  test("reorders a dropped material, and refuses drops inside a row or on a block's one", () => {
    const { controller, addBlock, names, drop, actions, glass, metal } = createMaterialHarness();
    drop(metal, metal, "above");
    drop(metal, glass, "below");
    assert.deepEqual(actions, [], "already there");
    drop(metal, glass, "above");
    assert.deepEqual(names(), ["Metal", "Glass"]);
    drop(metal, glass, "below");
    assert.deepEqual(names(), ["Glass", "Metal"]);

    const row = usageRowId(addBlock({ materialId: glass }).uuid);
    for (const [moved, targetId, where, accepted] of [
      [glass, metal, "above", true],
      [glass, metal, "inside", false],
      [row, metal, "above", false],
      [metal, row, "below", false]
    ] as const) {
      assert.equal(controller.acceptDrop({ movedIds: [moved], targetId, where }), accepted, where);
    }
  });
});
