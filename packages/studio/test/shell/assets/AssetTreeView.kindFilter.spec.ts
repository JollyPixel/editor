// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { KindFilter } from "@jolly-pixel/server";

// Import Internal Dependencies
import { AssetPath } from "../../../src/catalog/AssetPath.ts";
import { KIND_FILTER_CHANGE } from "../../../src/project/StudioProjectSettings.ts";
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

function kindTree(
  options?: TreeViewOptions
) {
  const tree = treeView(options);

  return {
    ...tree,
    offered: () => tree.view.kindOptions.map((option) => option.value)
  };
}

describe("AssetTreeView kind filter", () => {
  test("offers a kind only while it has assets or is the active filter", () => {
    const { catalog, applyChange, showKind, offered } = kindTree();

    assert.deepEqual(offered(), ["", "voxelmap"]);
    catalog.byId.set(MODEL_RECORD.id, MODEL_RECORD);
    applyChange();
    assert.deepEqual(offered(), ["", "voxelmap", "voxelmodel"]);

    showKind("voxelmodel");
    catalog.byId.delete(MODEL_RECORD.id);
    applyChange();
    assert.deepEqual(offered(), ["", "voxelmap", "voxelmodel"]);
    showKind("");
    assert.deepEqual(offered(), ["", "voxelmap"]);
  });

  test("leaves out a kind the project hides unless it is the active filter, keeping its assets", () => {
    const kindFilter = Object.assign(new EventTarget(), {
      kindFilter: new KindFilter(["voxelmodel"])
    });
    function replace(
      next: KindFilter
    ): void {
      kindFilter.kindFilter = next;
      kindFilter.dispatchEvent(new Event(KIND_FILTER_CHANGE));
    }
    const { node, showKind, offered } = kindTree({
      records: [MAP_RECORD, MODEL_RECORD],
      kindFilter
    });

    assert.deepEqual(offered(), ["", "voxelmap"]);
    assert.ok(node(`asset:${MODEL_RECORD.id}`));
    replace(KindFilter.NONE);
    assert.deepEqual(offered(), ["", "voxelmap", "voxelmodel"]);

    showKind("voxelmodel");
    replace(new KindFilter(["voxelmodel"]));
    assert.deepEqual(offered(), ["", "voxelmap", "voxelmodel"]);
    showKind("");
    assert.deepEqual(offered(), ["", "voxelmap"]);
  });

  test("hides folders without the kind but keeps one created under it", async() => {
    const { view, created, applyChange, showKind } = kindTree({
      records: [MAP_RECORD, record("tex-1", "pixelart", "textures/stone.pixelart")],
      folders: ["maps", "textures", "empty"]
    });
    function shown(): string[] {
      return ["maps", "textures", "empty", "maps/New folder", "maps/drafts"].filter(
        (path) => view.model.has(folderId(path))
      );
    }

    showKind("voxelmap");
    assert.deepEqual(shown(), ["maps"]);

    await view.createFolder(AssetPath.parse("maps"));
    applyChange();
    assert.deepEqual(created, [folderId("maps/New folder")]);
    assert.deepEqual(shown(), ["maps", "maps/New folder"]);
    await view.rename(folderId("maps/New folder"), "drafts");
    applyChange();
    assert.deepEqual(shown(), ["maps", "maps/drafts"]);

    showKind("voxelmap");
    assert.deepEqual(shown(), ["maps"]);
    showKind("");
    assert.deepEqual(shown(), ["maps", "textures", "empty", "maps/drafts"]);
  });
});
