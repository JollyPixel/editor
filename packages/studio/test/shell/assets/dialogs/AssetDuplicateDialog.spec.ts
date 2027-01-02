// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetPath } from "../../../../src/catalog/AssetPath.ts";
import type { AssetLeafData } from "../../../../src/catalog/AssetTreeModel.ts";
import { AssetDuplicateDialog } from "../../../../src/shell/assets/dialogs/AssetDuplicateDialog.ts";
import {
  kindEntry,
  kindSet
} from "../../../helpers/assets.ts";
import {
  mount,
  settle
} from "../../../helpers/elements.ts";

function leaf(
  kind: string,
  path: string
): AssetLeafData {
  return {
    type: "asset",
    id: kind,
    kind,
    path: AssetPath.parse(path)
  };
}

async function duplicating() {
  const dialog = await mount(new AssetDuplicateDialog());
  const answer = dialog.element.open({
    asset: leaf("voxelmodel", "models/hero.voxelmodel.json"),
    companions: [
      leaf("pixelart", "models/hero.pixelart"),
      leaf("voxelanimation", "models/hero.voxelanimation.json")
    ],
    kinds: kindSet([kindEntry("pixelart", "Pixel art", [".pixelart"])])
  });
  await settle(dialog.element);

  return {
    ...dialog,
    answer
  };
}

describe("AssetDuplicateDialog", () => {
  test("copies every companion unless it is reused", async() => {
    for (const [treatment, copied] of [
      ["copy", ["pixelart", "voxelanimation"]],
      ["reuse", ["voxelanimation"]]
    ] as const) {
      using dialog = await duplicating();
      assert.deepEqual(
        dialog.all("jolly-button-group").map((group) => group.getAttribute("label")),
        ["Pixel art", "voxelanimation"]
      );

      await dialog.change("jolly-button-group", treatment);
      await dialog.click("[data-action=confirm]");

      assert.deepEqual(await dialog.answer, copied);
    }
  });

  test("answers nothing once cancelled", async() => {
    using dialog = await duplicating();

    await dialog.click("[data-action=cancel]");

    assert.equal(await dialog.answer, null);
  });
});
