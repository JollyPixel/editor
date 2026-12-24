// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import {
  CATALOG_CREATE,
  CATALOG_RENAME
} from "@jolly-pixel/asset-server/client";
import type { JollyReparentDetail } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { AssetPath } from "../../../src/catalog/AssetPath.ts";
import { assetNodeId } from "../../../src/catalog/AssetTreeModel.ts";
import { CatalogPresence } from "../../../src/catalog/CatalogPresence.ts";
import { LARGE_FILE_BYTES } from "../../../src/shell/assets/fileSize.ts";
import { folderId } from "../../helpers/assets.ts";
import {
  MAP_RECORD,
  MODEL_MAX_CONTENT_BYTES,
  MODEL_RECORD,
  treeView,
  type TreeViewOptions
} from "../../helpers/assetTreeView.ts";
import { ChatRoom } from "../../helpers/chatRoom.ts";
import { readChips } from "../../helpers/notifications.ts";

// CONSTANTS
const kMap = assetNodeId(MAP_RECORD.id);
const kModel = assetNodeId(MODEL_RECORD.id);
const kMaps = folderId("maps");

async function replacedModel(
  picks: Array<File | null>,
  options: TreeViewOptions = {}
) {
  const tree = treeView({
    records: [MAP_RECORD, MODEL_RECORD],
    picks: [...picks],
    ...options
  });
  for (let pick = 0; pick < picks.length; pick++) {
    tree.view.run("replace", [kModel]);
    await setImmediate();
  }

  return tree;
}

describe("AssetTreeView", () => {
  test("shows a new name while renaming and the old one again when the rename fails", async() => {
    const { catalog, view, errors, node } = treeView();
    catalog.failure = "disk full";

    const renaming = view.rename(kMap, "world");
    assert.equal(node(kMap)?.label, "world.voxelmap.json");
    await renaming;

    assert.equal(node(kMap)?.label, "overworld.voxelmap.json");
    assert.equal(errors.length, 1);
  });

  test("badges the row of an asset when a peer opens it", () => {
    const room = new ChatRoom();
    using presence = new CatalogPresence(room);
    const { node } = treeView({
      records: [MAP_RECORD, MODEL_RECORD],
      presence
    });

    assert.equal(node(kMap)?.badges, undefined);
    room.shows("alice", MAP_RECORD.id);

    assert.deepEqual(node(kMap)?.badges?.map((badge) => badge.title), ["Alice · Editing"]);
    assert.equal(node(kModel)?.badges, undefined);
  });

  test("a role without the rename and create rights renames, moves and adds nothing", async() => {
    const { catalog, view, errors, created, ...tree } = treeView({
      folders: ["maps", "world"]
    });
    const intoWorld: JollyReparentDetail = {
      movedIds: [kMap],
      targetId: folderId("world"),
      where: "inside"
    };
    assert.equal(view.acceptsDrop(intoWorld), true);
    catalog.refuse(CATALOG_RENAME, CATALOG_CREATE);

    await view.rename(kMap, "world");
    await view.move(intoWorld);
    view.createAsset("voxelmap", AssetPath.parse("maps"));
    await tree.drop([new File(["txt"], "notes.txt")]);
    tree.applyChange();

    assert.deepEqual(tree.paths(), [MAP_RECORD.path]);
    assert.deepEqual(created, []);
    assert.deepEqual(errors, ["Your role cannot add assets to this project"]);
    assert.deepEqual([view.allows("rename", [kMap]), view.acceptsDrop(intoWorld)], [false, false]);
  });

  test("moves an asset into a folder, and deletes a folder once confirmed", async() => {
    const { view, prompted, paths, applyChange } = treeView({
      folders: ["maps", "world"]
    });

    await view.move({ movedIds: [kMap], targetId: folderId("world"), where: "inside" });
    applyChange();
    assert.deepEqual(paths(), ["world/overworld.voxelmap.json"]);
    view.run("delete", [folderId("world")]);
    view.run("delete", [kMaps]);
    await setImmediate();
    applyChange();

    assert.deepEqual(prompted, [`delete ${MAP_RECORD.id}`]);
    assert.deepEqual([paths(), view.nodes], [[], []]);
  });

  test("offers share only when the studio can share, and only on one asset", () => {
    for (const sharing of [false, true]) {
      const { view, prompted } = treeView({ sharing });

      view.run("share", [kMap]);
      view.run("share", [kMaps]);

      assert.deepEqual(
        [view.allows("share", [kMap]), view.allows("share", [kMaps])],
        [sharing, false]
      );
      assert.deepEqual(prompted, sharing ? [`share ${MAP_RECORD.id}`] : []);
    }
  });

  test("opens and renames through the page's prompts, rename on one row only", () => {
    const { view, prompted } = treeView({ records: [MAP_RECORD, MODEL_RECORD] });

    view.run("open", [kMap]);
    view.run("open-window", [kMap]);
    view.run("rename", [kMap, kModel]);
    view.select([kModel]);
    view.run("rename");

    assert.deepEqual(prompted, [
      "open map-1 in a tab",
      "open map-1 in a window",
      `rename ${kModel}`
    ]);
  });

  test("replaces an asset with a file of its format or one its kind converts, refusing others", async() => {
    const { catalog, view, prompted, notifications } = await replacedModel([
      new File(["json"], "Hero.VoxelModel.json"),
      new File(["vox"], "tree.vox"),
      new File(["txt"], "notes.txt"),
      null
    ]);
    view.run("replace", [kMap, kModel]);

    assert.deepEqual(catalog.replaced, [
      { assetId: MODEL_RECORD.id, content: "json", from: undefined },
      { assetId: MODEL_RECORD.id, content: "vox", from: ".vox" }
    ]);
    assert.deepEqual(readChips(notifications), [
      "error Could not replace \"hero.voxelmodel.json\" with \"notes.txt\": " +
      "it is not a .voxelmodel.json file",
      "success Replaced \"hero.voxelmodel.json\": with \"tree.vox\"",
      "success Replaced \"hero.voxelmodel.json\": with \"Hero.VoxelModel.json\""
    ]);
    assert.deepEqual([...new Set(prompted)], ["pick .voxelmodel.json,.vox"]);
    assert.equal(prompted.length, 4);
  });

  test("refuses a replacement over its kind's limit and sends a large one once confirmed", async() => {
    for (const acceptLargeFiles of [false, true]) {
      const { catalog, errors, prompted } = await replacedModel(
        [MODEL_MAX_CONTENT_BYTES, LARGE_FILE_BYTES].map(
          (size) => new File([new Uint8Array(size + 1)], "new.voxelmodel.json")
        ),
        { acceptLargeFiles }
      );

      assert.deepEqual(errors, [
        "Could not replace \"hero.voxelmodel.json\": \"new.voxelmodel.json\" is larger than 12 MiB"
      ]);
      assert.equal(prompted.at(-1), "confirm large new.voxelmodel.json");
      assert.equal(catalog.replaced.length, acceptLargeFiles ? 1 : 0);
    }
  });

  test("turns the replace notification into the catalog's refusal", async() => {
    const { catalog, view, errors, notifications } = treeView({
      records: [MODEL_RECORD],
      picks: [new File(["json"], "Hero.VoxelModel.json")]
    });
    catalog.failure = "disk full";

    view.run("replace", [kModel]);
    await setImmediate();

    assert.deepEqual(errors, []);
    assert.deepEqual(readChips(notifications), [
      "error Could not replace \"hero.voxelmodel.json\": disk full"
    ]);
  });
});
