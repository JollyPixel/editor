// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetPath } from "../../../src/catalog/AssetPath.ts";
import { assetNodeId } from "../../../src/catalog/AssetTreeModel.ts";
import type { AssetTreeView } from "../../../src/shell/assets/AssetTreeView.ts";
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

const kCaveRecords = [
  record("cave", "voxelmap", "maps/cave.voxelmap.json"),
  record("cave-blocks", "blockset", "maps/cave.blockset.json"),
  record("cave-2", "voxelmap", "maps/cave-2.voxelmap.json")
];
const kCaveEdges = { cave: ["cave-blocks"] };

function draftedMap(
  options?: TreeViewOptions
) {
  return drafted(
    options,
    (view) => view.createAsset("voxelmap", AssetPath.parse("maps"))
  );
}

function duplicatedCave(
  options: TreeViewOptions
) {
  return drafted(
    { records: kCaveRecords, ...options },
    (view) => view.run("duplicate", [assetNodeId("cave")])
  );
}

function drafted(
  options: TreeViewOptions | undefined,
  begin: (view: AssetTreeView) => void
) {
  const tree = treeView(options);
  tree.view.expansion.collapseAll();
  begin(tree.view);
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

  test("duplicates an asset under a free name, asking which companions to copy", async() => {
    for (const [options, prompted, copied] of [
      [{ edges: kCaveEdges, copies: ["cave-blocks"] }, ["copy cave with cave-blocks"], ["cave-blocks"]],
      [{ edges: kCaveEdges, copies: [] }, ["copy cave with cave-blocks"], []],
      [{}, [], []]
    ] as const) {
      const { catalog, view, draft, endNaming, ...tree } = duplicatedCave(options);

      assert.equal(draft(), "cave-3.voxelmap.json");
      await endNaming("grotto");

      assert.deepEqual(tree.prompted, prompted);
      assert.deepEqual(catalog.duplicated, [["cave", "maps/grotto.voxelmap.json", ...copied]]);
      assert.deepEqual(tree.revealed, [assetNodeId("copy-of-cave")]);
      assert.deepEqual(view.selected, [assetNodeId("copy-of-cave")]);
      assert.deepEqual(tree.pending(), []);
    }
  });

  test("offers the companions the asset has once the copy is named", async() => {
    const { catalog, applyChange, endNaming, ...tree } = duplicatedCave({ edges: kCaveEdges });

    catalog.byId.delete("cave-blocks");
    applyChange();
    await endNaming("grotto");

    assert.deepEqual(tree.prompted, []);
    assert.deepEqual(catalog.duplicated, [["cave", "maps/grotto.voxelmap.json"]]);
  });

  test("duplicates nothing when the naming or the companion choice is cancelled", async() => {
    for (const name of [null, "grotto"]) {
      const { catalog, draft, endNaming } = duplicatedCave({ edges: kCaveEdges });

      await endNaming(name);

      assert.deepEqual(catalog.duplicated, []);
      assert.equal(draft(), undefined);
    }
  });
});
