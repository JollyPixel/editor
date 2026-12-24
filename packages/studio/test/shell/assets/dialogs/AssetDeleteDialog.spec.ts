// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetOccupancy } from "../../../../src/catalog/AssetOccupancy.ts";
import { AssetDeleteDialog } from "../../../../src/shell/assets/dialogs/AssetDeleteDialog.ts";
import { createCompanionModel } from "../../../helpers/assetTree.ts";
import { folderId } from "../../../helpers/assets.ts";
import {
  mount,
  readText,
  settle
} from "../../../helpers/elements.ts";

async function deleting(
  ...ids: string[]
) {
  const dialog = await mount(new AssetDeleteDialog());
  const answer = dialog.element.open({
    deletion: createCompanionModel().planDeletion(ids),
    occupancy: AssetOccupancy.EMPTY
  });
  await settle(dialog.element);

  return {
    ...dialog,
    answer,
    heading: () => dialog.find("jolly-dialog").getAttribute("heading"),
    listed: () => dialog.all("li").map(readText)
  };
}

describe("AssetDeleteDialog", () => {
  test("deletes the companions too unless their box is cleared", async() => {
    for (const companions of [true, false]) {
      using dialog = await deleting("asset:model-hero");
      assert.equal(dialog.heading(), "Delete \"hero.voxelmodel.json\"?");
      assert.deepEqual(dialog.listed(), ["models/hero.pixelart"]);

      if (!companions) {
        await dialog.change("jolly-checkbox", false);
      }
      await dialog.click("[data-action=confirm]");

      assert.deepEqual(await dialog.answer, { companions });
    }
  });

  test("lists what still references the asset, and answers nothing once cancelled", async() => {
    using dialog = await deleting("asset:blockset-overworld");

    assert.deepEqual(dialog.listed(), ["maps/cave.voxelmap.json", "maps/overworld.voxelmap.json"]);
    assert.equal(dialog.text("[data-action=confirm]"), "Delete anyway");
    await dialog.click("[data-action=cancel]");
    assert.equal(await dialog.answer, null);
  });

  test("counts the assets of a folder or of several items", async() => {
    using folder = await deleting(folderId("models"));
    using several = await deleting("asset:map-cave", "asset:notes-hero");

    assert.equal(folder.heading(), "Delete folder \"models\"?");
    assert.equal(several.heading(), "Delete 2 items?");
    assert.match(folder.text("jolly-dialog"), /3 assets will be deleted/);
  });
});
