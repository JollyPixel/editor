// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetPath } from "../../../src/catalog/AssetPath.ts";
import {
  assetNodeId,
  folderNodeId
} from "../../../src/catalog/AssetTreeModel.ts";
import { FakeTreeCatalog } from "../../helpers/assetTree.ts";
import {
  MAP_RECORD,
  treeView
} from "../../helpers/assetTreeView.ts";

// CONSTANTS
const kMaps = folderNodeId(AssetPath.parse("maps"));
const kCaves = folderNodeId(AssetPath.parse("maps/caves"));
const kSounds = folderNodeId(AssetPath.parse("sounds"));

function nestedCatalog(): FakeTreeCatalog {
  return new FakeTreeCatalog([MAP_RECORD], ["maps", "maps/caves", "sounds"]);
}

describe("AssetTreeView expansion", () => {
  test("starts with every folder expanded, those added later included", () => {
    const catalog = new FakeTreeCatalog([MAP_RECORD], ["maps"]);
    const { view } = treeView(catalog);
    const atFirst = view.expansion.expandedIds;

    catalog.folderPaths.add("sounds");
    catalog.change();
    view.refresh();

    assert.deepEqual(atFirst, [kMaps]);
    assert.deepEqual(new Set(view.expansion.expandedIds), new Set([kMaps, kSounds]));
  });

  test("reopens with the folders left collapsed", () => {
    const { view, browserState } = treeView(nestedCatalog());
    view.expansion.toggle(kMaps);

    const { view: reopened } = treeView(nestedCatalog(), { browserState });

    assert.deepEqual(new Set(reopened.expansion.expandedIds), new Set([kCaves, kSounds]));
  });

  test("collapses then expands every folder, nested ones included", () => {
    const { view, browserState } = treeView(nestedCatalog());

    view.expansion.collapseAll();
    const collapsed = view.expansion.expandedIds;
    view.expansion.expandAll();

    assert.deepEqual(collapsed, []);
    assert.deepEqual(
      new Set(view.expansion.expandedIds),
      new Set([kMaps, kCaves, kSounds])
    );
    assert.equal(browserState.collapsedFolders.size, 0);
  });

  test("a folder opened after a rename stays open when it takes its old name back", async() => {
    const catalog = new FakeTreeCatalog([MAP_RECORD], ["maps"]);
    const { view } = treeView(catalog);
    const maps = folderNodeId(AssetPath.parse("maps"));
    const world = folderNodeId(AssetPath.parse("world"));
    view.expansion.toggle(maps, false);
    await view.rename(maps, "world");
    catalog.change();
    view.refresh();
    view.expansion.toggle(world, true);

    await view.rename(world, "maps");
    catalog.change();
    view.refresh();

    assert.deepEqual(view.expansion.expandedIds, [maps]);
  });

  test("a new asset opens every folder above it after collapse all", () => {
    const catalog = new FakeTreeCatalog([
      {
        ...MAP_RECORD,
        path: "maps/caves/deep.voxelmap.json"
      }
    ], ["maps", "maps/caves", "sounds"]);
    const { view } = treeView(catalog);
    view.select([assetNodeId(MAP_RECORD.id)]);
    view.expansion.collapseAll();

    view.createAsset("voxelmap", view.selection().folder);

    assert.deepEqual(new Set(view.expansion.expandedIds), new Set([kMaps, kCaves]));
  });

  test("a collapsed folder follows its renamed parent while a kind filter hides it", async() => {
    const catalog = nestedCatalog();
    const { view, browserState } = treeView(catalog);
    view.expansion.toggle(kCaves, false);
    view.filter("voxelmap");
    view.refresh();

    await view.rename(kMaps, "world");
    catalog.change();
    view.filter("");
    view.refresh();

    assert.deepEqual(browserState.collapsedFolders, new Set(["world/caves"]));
    assert.deepEqual(
      new Set(view.expansion.expandedIds),
      new Set([folderNodeId(AssetPath.parse("world")), kSounds])
    );
  });

  test("a folder deleted while collapsed comes back expanded", () => {
    const catalog = nestedCatalog();
    const { view, browserState } = treeView(catalog);
    view.expansion.toggle(kSounds, false);
    catalog.folderPaths.delete("sounds");
    catalog.change();
    view.refresh();
    const stored = browserState.collapsedFolders;

    catalog.folderPaths.add("sounds");
    catalog.change();
    view.refresh();

    assert.equal(stored.size, 0);
    assert.ok(view.expansion.expandedIds.includes(kSounds));
  });

  test("a renamed folder stays collapsed until the catalog applies the rename", async() => {
    const { view } = treeView(nestedCatalog());
    view.expansion.toggle(kMaps, false);

    await view.rename(kMaps, "world");
    view.refresh();

    assert.ok(view.model.has(kMaps));
    assert.ok(!view.expansion.expandedIds.includes(kMaps));
  });

  test("leaves the folders a kind filter hides as they were", () => {
    const { view } = treeView(nestedCatalog());
    view.expansion.toggle(kSounds, false);
    view.filter("voxelmap");
    view.refresh();

    view.expansion.collapseAll();
    view.expansion.expandAll();
    view.filter("");
    view.refresh();

    assert.deepEqual(new Set(view.expansion.expandedIds), new Set([kMaps, kCaves]));
  });
});
