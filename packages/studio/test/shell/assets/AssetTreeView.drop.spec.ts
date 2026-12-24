// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import type {
  ConversionChoice,
  ConvertibleFiles
} from "../../../src/catalog/AssetDrop.ts";
import { LARGE_FILE_BYTES } from "../../../src/shell/assets/fileSize.ts";
import { folderId } from "../../helpers/assets.ts";
import {
  MODEL_MAX_CONTENT_BYTES,
  TREE_KINDS,
  treeView
} from "../../helpers/assetTreeView.ts";
import { readChips } from "../../helpers/notifications.ts";

async function convertAll(
  { kinds }: ConvertibleFiles
): Promise<ConversionChoice> {
  return { convertTo: kinds[0] };
}

function files(
  ...names: string[]
): File[] {
  return names.map((name) => new File(["content"], name));
}

function createFile(
  size: number,
  name: string
): File {
  return new File([new Uint8Array(size)], name);
}

describe("AssetTreeView dropped files", () => {
  test("asks once per convertible format and adds the files in the folder", async() => {
    const { view, errors, notifications, drop, ...tree } = treeView();
    const asked: string[] = [];
    view.expansion.collapseAll();

    await drop(files("hero.png", "tiles.png", "tree.vox", "notes.txt", "photos.zip"), async(group) => {
      asked.push(group.format);

      return group.format === ".png" ?
        { convertTo: TREE_KINDS.findEntry("pixelart") ?? null } :
        null;
    });
    tree.applyChange();

    assert.deepEqual(asked, [".png", ".vox"]);
    assert.deepEqual(tree.paths(), [
      "maps/hero.pixelart",
      "maps/notes.txt",
      "maps/overworld.voxelmap.json",
      "maps/photos.zip",
      "maps/tiles.pixelart"
    ]);
    assert.deepEqual(tree.expanded(), [folderId("maps")]);
    assert.deepEqual(errors, []);
    assert.deepEqual(readChips(notifications), ["success Added 4 files"]);
  });

  test("shows the files as pending rows, with their progress, until the catalog lists them", async() => {
    const { catalog, revealed, notifications, drop, ...tree } = treeView();
    const release = catalog.hold();

    const importing = drop(files("hero.png", "tree.vox", "notes.txt"), convertAll);
    await setImmediate();
    const whileAdding = tree.pending();
    assert.deepEqual(whileAdding, [
      "maps/hero.pixelart: Converting to Pixel art",
      "maps/notes.txt: Adding",
      "maps/tree.voxelmodel.json: Converting to Voxel model"
    ]);
    const progress = notifications.entries[0].progress ?? 0;
    assert.ok(Math.abs(progress - (2 / 9)) < 1e-9, String(progress));
    release();
    await importing;
    assert.deepEqual(tree.pending(), whileAdding);
    assert.equal(notifications.entries[0].progress, null);
    tree.applyChange();

    assert.deepEqual(tree.pending(), []);
    assert.deepEqual(tree.paths(), [
      "maps/hero.pixelart",
      "maps/notes.txt",
      "maps/overworld.voxelmap.json",
      "maps/tree.voxelmodel.json"
    ]);
    assert.equal(revealed.length, 1);
    assert.match(revealed[0], /^asset:created-\d$/);
  });

  test("reveals a file the catalog lists before its add resolves", async() => {
    const { catalog, view, revealed, pending, drop } = treeView();
    catalog.echoBeforeReply = true;

    await drop(files("notes.txt"));
    view.refresh();

    assert.deepEqual(pending(), []);
    assert.deepEqual(revealed, ["asset:created-1"]);
  });

  test("removes the pending rows of the files the catalog refuses", async() => {
    for (const [names, chip] of [
      [["notes.txt"], "error Could not add \"notes.txt\": disk full"],
      [["a.txt", "b.txt"], "error Could not add 2 files: \"a.txt\": disk full\n\"b.txt\": disk full"]
    ] as const) {
      const { catalog, errors, revealed, notifications, pending, drop } = treeView();
      catalog.failure = "disk full";

      await drop(files(...names));

      assert.deepEqual([pending(), errors, revealed], [[], [], []]);
      assert.deepEqual(readChips(notifications), [chip]);
    }
  });

  test("refuses a file over the limit of the kind it becomes, adds large ones once confirmed", async() => {
    for (const [acceptLargeFiles, added] of [
      [false, ["maps/notes.txt"]],
      [true, ["maps/notes.txt", "maps/scan.txt"]]
    ] as const) {
      const { errors, prompted, paths, applyChange, drop } = treeView({
        records: [],
        acceptLargeFiles
      });

      await drop([
        createFile(MODEL_MAX_CONTENT_BYTES + 1, "hero.voxelmodel.json"),
        createFile(MODEL_MAX_CONTENT_BYTES + 1, "ship.vox"),
        createFile(LARGE_FILE_BYTES + 1, "scan.txt"),
        ...files("notes.txt")
      ], convertAll);
      applyChange();

      assert.deepEqual(errors, [
        "Could not add \"hero.voxelmodel.json\": it is larger than 12 MiB",
        "Could not add \"ship.vox\": it is larger than 12 MiB"
      ]);
      assert.deepEqual(prompted, ["confirm large scan.txt"]);
      assert.deepEqual(paths(), added);
    }
  });
});
