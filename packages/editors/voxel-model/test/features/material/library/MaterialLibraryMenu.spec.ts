// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MaterialSurface } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { usageRowId } from "#src/features/material/library/usageRows.ts";
import {
  createMaterialHarness,
  preset
} from "../materialHarness.ts";

// CONSTANTS
const kPoint = { x: 12, y: 34 };

describe("MaterialLibraryController.openMenu", () => {
  test("runs the actions of the tree, of a material and of no block row", async() => {
    const { controller, prompts, addBlock, names, glass } = createMaterialHarness();
    const row = usageRowId(addBlock({ materialId: glass }).uuid);
    function labels(
      id: string | null
    ) {
      return controller.openMenu(id).items.map((entry) => (entry === "separator" ? "-" : entry.label));
    }

    assert.deepEqual(labels(null), ["New Material…", "-", "Paste"]);
    assert.deepEqual(labels(glass), ["Rename", "Duplicate", "Copy", "-", "Delete"]);
    assert.deepEqual(labels(row), []);

    await controller.openMenu(null).run("paste", kPoint);
    assert.deepEqual(names(), ["Glass", "Metal"], "empty clipboard");
    await controller.openMenu(null).run("new-material", kPoint);
    await controller.openMenu(glass).run("rename", kPoint);
    await controller.openMenu(glass).run("copy", kPoint);
    await controller.openMenu(null).run("paste", kPoint);

    assert.deepEqual(names(), ["Glass", "Metal", "Metal", "Glass"]);
    assert.deepEqual(prompts, [["preset", kPoint], ["rename", glass]]);
  });

  test("runs nothing for a row removed since its menu opened, or an action it did not list", async() => {
    const { document, controller, names, glass } = createMaterialHarness();
    const menu = controller.openMenu(glass);

    await controller.openMenu(null).run("delete", kPoint);
    document.removeMaterial(glass);
    await menu.run("duplicate", kPoint);

    assert.deepEqual(names(), ["Metal"]);
  });

  test("without material rights sends no command and offers only Copy until they return", async() => {
    const {
      access, controller, surface, selection, addBlock, drop, actions, prompts, glass, metal
    } = createMaterialHarness();
    function enabled(
      id: string | null
    ) {
      return controller.openMenu(id).items.flatMap((entry) => (
        entry === "separator" || entry.disabled === true ? [] : [entry.label]
      ));
    }
    selection.select(addBlock().uuid);
    controller.select(glass);
    access.grant("hierarchy");
    actions.length = 0;
    const copied = controller.copy(glass);
    assert.ok(copied);

    controller.create(preset("metal"));
    controller.duplicate(glass);
    controller.rename(glass, "Frosted");
    controller.assign(glass);
    await controller.remove(glass);
    drop(glass, metal, "below");
    surface.commit(MaterialSurface.create());

    assert.equal(controller.paste(copied), false);
    assert.deepEqual([actions, prompts, controller.editable], [[], [], false]);
    assert.deepEqual([enabled(null), enabled(glass)], [[], ["Copy"]]);

    access.grant("materials");
    controller.assign(glass);
    assert.deepEqual(actions, ["node-material-changed"]);
    assert.deepEqual(enabled(null), ["New Material…", "Paste"]);
  });
});
