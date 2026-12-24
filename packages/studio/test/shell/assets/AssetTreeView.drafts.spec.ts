// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetPath } from "../../../src/catalog/AssetPath.ts";
import { assetNodeId } from "../../../src/catalog/AssetTreeModel.ts";
import {
  folderId,
  record
} from "../../helpers/assets.ts";
import {
  MAP_RECORD,
  MODEL_RECORD,
  treeView,
  type TreeViewOptions
} from "../../helpers/assetTreeView.ts";

// CONSTANTS
const kSharedBlocksets = {
  records: [
    MAP_RECORD,
    MODEL_RECORD,
    ...["a", "b", "z"].map(
      (name) => record(`blockset-${name}`, "blockset", `shared/${name}.blockset.json`)
    )
  ],
  edges: {
    "map-1": ["blockset-z"],
    "model-1": ["blockset-a"]
  }
};

function draftedMap(
  options?: TreeViewOptions
) {
  const tree = treeView(options);
  tree.view.expansion.collapseAll();
  tree.view.createAsset("voxelmap", AssetPath.parse("maps"));
  const [draftId] = tree.created;

  return {
    ...tree,
    draft: () => tree.node(draftId)?.label,
    async endNaming(
      name: string | null
    ): Promise<void> {
      await tree.view.endRename(draftId, name);
      tree.applyChange();
    }
  };
}

describe("AssetTreeView drafts", () => {
  test("creates a new asset only once its draft row is named", async() => {
    const { catalog, view, draft, endNaming, ...tree } = draftedMap();

    assert.equal(draft(), "New voxel map.voxelmap.json");
    assert.equal(catalog.byId.size, 1);
    await endNaming("world");

    assert.deepEqual(tree.expanded(), [folderId("maps")]);
    assert.equal(catalog.byId.get("created-1")?.path, "maps/world.voxelmap.json");
    assert.deepEqual(tree.revealed, [assetNodeId("created-1")]);
    assert.deepEqual(view.selected, [assetNodeId("created-1")]);
    assert.deepEqual([tree.pending(), tree.prompted], [[], []]);
    assert.deepEqual(catalog.createOptions[0].companions, {});
  });

  test("links the companion picked among existing ones, most used by the kind first", async() => {
    const { catalog, prompted, endNaming } = draftedMap({
      ...kSharedBlocksets,
      companionLinks: { blockset: "blockset-z" }
    });

    await endNaming("world");

    assert.deepEqual(prompted, ["choose blockset blockset-z,blockset-a,blockset-b"]);
    assert.deepEqual(catalog.createOptions[0].companions, { blockset: "blockset-z" });
    assert.equal(catalog.byId.get("created-1")?.path, "maps/world.voxelmap.json");
  });

  test("creates nothing when the naming or the companion choice is cancelled", async() => {
    for (const [options, name] of [
      [undefined, null],
      [kSharedBlocksets, "world"]
    ] as const) {
      const { catalog, draft, pending, endNaming } = draftedMap(options);

      await endNaming(name);

      assert.deepEqual(catalog.createOptions, []);
      assert.equal(draft(), undefined);
      assert.deepEqual(pending(), []);
    }
  });
});
