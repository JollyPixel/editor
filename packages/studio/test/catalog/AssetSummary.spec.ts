// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetSelection } from "../../src/catalog/AssetSelection.ts";
import {
  NO_ASSET_SUMMARY,
  summarizeSelection
} from "../../src/catalog/AssetSummary.ts";
import {
  folderId,
  kindEntry,
  kindSet
} from "../helpers/assets.ts";
import { createCompanionModel } from "../helpers/assetTree.ts";

// CONSTANTS
const kModel = createCompanionModel();
const kKinds = kindSet([
  kindEntry("voxelmap", "Voxel map", [".voxelmap.json"], {
    icon: "voxel-map",
    preview: "frame"
  }),
  kindEntry("blockset", "Blockset", [".blockset.json"], {
    preview: "server"
  })
], {
  "voxel-map": ["voxelmap"]
});

function summarize(
  ...nodeIds: string[]
) {
  return summarizeSelection(
    new AssetSelection(kModel, nodeIds),
    kKinds,
    (assetId) => `${assetId}@r1`
  );
}

describe("AssetSelection", () => {
  test("creates inside a folder, else beside the first row the model still holds", () => {
    const hero = "asset:model-hero";
    const cases: Array<[string[], string | undefined, boolean, string]> = [
      [[], undefined, false, ""],
      [[hero], "model-hero", false, "models"],
      [[folderId("models")], undefined, true, "models"],
      [[hero, "asset:map-cave"], undefined, false, "models"],
      [["asset:gone", hero], "model-hero", false, "models"]
    ];

    for (const [nodeIds, assetId, isFolder, folder] of cases) {
      const selection = new AssetSelection(kModel, nodeIds);

      assert.deepEqual(
        [selection.asset?.id, selection.isFolder, selection.folder.toString()],
        [assetId, isFolder, folder],
        nodeIds.join()
      );
    }
    assert.deepEqual(new AssetSelection(kModel, ["asset:gone", hero]).nodeIds, [hero]);
  });
});

describe("summarizeSelection", () => {
  test("names the kind and folder of an asset, with what opens and previews it", () => {
    assert.deepEqual(summarize("asset:map-cave"), {
      subject: "asset",
      title: "cave.voxelmap.json",
      icon: "voxel-map",
      kindLabel: "Voxel map",
      location: "/maps",
      editableAssetId: "map-cave",
      preview: {
        assetId: "map-cave",
        revision: "map-cave@r1",
        source: "frame"
      }
    });
    assert.partialDeepStrictEqual(summarize("asset:blockset-overworld"), {
      kindLabel: "Blockset",
      editableAssetId: null,
      preview: {
        source: "server"
      }
    });
  });

  test("shows the raw kind of an asset of an unknown kind, without preview", () => {
    assert.partialDeepStrictEqual(summarize("asset:notes-hero"), {
      kindLabel: "binary",
      editableAssetId: null,
      preview: null
    });
  });

  test("describes a folder from its parent, several rows by their count, else nothing", () => {
    assert.deepEqual(summarize(folderId("models")), {
      subject: "folder",
      title: "models",
      icon: "folder",
      kindLabel: "Folder",
      location: "/"
    });
    assert.deepEqual(summarize("asset:map-cave", "asset:model-hero"), {
      subject: "many",
      count: 2
    });
    assert.equal(summarize(), NO_ASSET_SUMMARY);
    assert.equal(summarize("asset:gone"), NO_ASSET_SUMMARY);
  });
});
