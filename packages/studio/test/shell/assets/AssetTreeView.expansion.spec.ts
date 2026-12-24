// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  folderId,
  record
} from "../../helpers/assets.ts";
import {
  MAP_RECORD,
  treeView,
  type TreeViewOptions
} from "../../helpers/assetTreeView.ts";

// CONSTANTS
const kMaps = folderId("maps");
const kCaves = folderId("maps/caves");
const kSounds = folderId("sounds");

function nestedTree(
  options: TreeViewOptions = {}
) {
  return treeView({
    folders: ["maps", "maps/caves", "sounds"],
    ...options
  });
}

describe("AssetTreeView expansion", () => {
  test("starts with every folder expanded, those added later included", () => {
    const { catalog, applyChange, expanded } = treeView();

    assert.deepEqual(expanded(), [kMaps]);
    catalog.folderPaths.add("sounds");
    applyChange();

    assert.deepEqual(expanded(), [kMaps, kSounds]);
  });

  test("reopens with the folders left collapsed", () => {
    const { view, browserState } = nestedTree();

    view.expansion.toggle(kMaps);

    assert.deepEqual(nestedTree({ browserState }).expanded(), [kCaves, kSounds]);
  });

  test("collapses then expands every folder, nested ones included", () => {
    const { view, browserState, expanded } = nestedTree();

    view.expansion.collapseAll();
    assert.deepEqual(expanded(), []);
    view.expansion.expandAll();

    assert.deepEqual(expanded(), [kMaps, kCaves, kSounds]);
    assert.equal(browserState.collapsedFolders.size, 0);
  });

  test("hands the tree the same expanded list until a folder toggles", () => {
    const { view, applyChange } = treeView();
    const before = view.expansion.expandedIds;

    view.select([`asset:${MAP_RECORD.id}`]);
    applyChange();

    assert.equal(view.expansion.expandedIds, before);
    view.expansion.toggle(kMaps, false);
    assert.deepEqual(view.expansion.expandedIds, []);
  });

  test("keeps a renamed folder collapsed and selected under its new path", async() => {
    const { view, browserState, applyChange, expanded } = treeView();
    const world = folderId("world");
    view.expansion.toggle(kMaps, false);
    view.select([kMaps]);

    await view.rename(kMaps, "world");
    view.refresh();
    assert.ok(view.model.has(kMaps));
    assert.deepEqual(expanded(), []);
    applyChange();

    assert.ok(view.model.has(world));
    assert.deepEqual(expanded(), []);
    assert.deepEqual(view.selected, [world]);
    assert.deepEqual(browserState.collapsedFolders, new Set(["world"]));
  });

  test("a folder opened after a rename stays open when it takes its old name back", async() => {
    const { view, applyChange, expanded } = treeView();
    view.expansion.toggle(kMaps, false);
    await view.rename(kMaps, "world");
    applyChange();

    view.expansion.toggle(folderId("world"), true);
    await view.rename(folderId("world"), "maps");
    applyChange();

    assert.deepEqual(expanded(), [kMaps]);
  });

  test("a new asset opens every folder above it after collapse all", () => {
    const { view, expanded } = nestedTree({
      records: [record("deep", "voxelmap", "maps/caves/deep.voxelmap.json")]
    });
    view.select(["asset:deep"]);
    view.expansion.collapseAll();

    view.createAsset("voxelmap", view.selection().folder);

    assert.deepEqual(expanded(), [kMaps, kCaves]);
  });

  test("a collapsed folder follows its renamed parent while a kind filter hides it", async() => {
    const { catalog, view, browserState, showKind, expanded } = nestedTree();
    view.expansion.toggle(kCaves, false);
    showKind("voxelmap");

    await view.rename(kMaps, "world");
    catalog.change();
    showKind("");

    assert.deepEqual(browserState.collapsedFolders, new Set(["world/caves"]));
    assert.deepEqual(expanded(), [kSounds, folderId("world")]);
  });

  test("a folder deleted while collapsed comes back expanded", () => {
    const { catalog, view, browserState, applyChange, expanded } = nestedTree();
    view.expansion.toggle(kSounds, false);

    catalog.folderPaths.delete("sounds");
    applyChange();
    assert.equal(browserState.collapsedFolders.size, 0);
    catalog.folderPaths.add("sounds");
    applyChange();

    assert.ok(expanded().includes(kSounds));
  });

  test("leaves the folders a kind filter hides as they were", () => {
    const { view, showKind, expanded } = nestedTree();
    view.expansion.toggle(kSounds, false);

    showKind("voxelmap");
    view.expansion.collapseAll();
    view.expansion.expandAll();
    showKind("");

    assert.deepEqual(expanded(), [kMaps, kCaves]);
  });
});
