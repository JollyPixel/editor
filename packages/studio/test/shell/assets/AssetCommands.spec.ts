// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetPath } from "../../../src/catalog/AssetPath.ts";
import {
  AssetTreeModel,
  type AssetRelocation
} from "../../../src/catalog/AssetTreeModel.ts";
import { commandsFailingAt } from "../../helpers/assetCommands.ts";
import {
  folderId,
  kindEntry
} from "../../helpers/assets.ts";
import { createCompanionModel } from "../../helpers/assetTree.ts";

// CONSTANTS
const kMapKind = kindEntry("voxelmap", "Voxel map", [".voxelmap.json"]);
const kModel = createCompanionModel();

function relocation(
  from: string,
  to: string,
  count: number,
  type: AssetRelocation["type"] = "folder"
): AssetRelocation {
  return {
    nodeId: folderId(from),
    type,
    from: AssetPath.parse(from),
    to: AssetPath.parse(to),
    renames: Array.from({ length: count }, (_, index) => {
      return {
        assetId: `${from}-${index}`,
        to: `${to}/${index}`
      };
    })
  };
}

describe("AssetCommands", () => {
  test("creates a new asset of a kind at a path, linking the chosen companions", async() => {
    const { commands, created, errors } = commandsFailingAt(1);
    const path = AssetPath.parse("maps/world.voxelmap.json");
    const companions = { blockset: "shared-blockset" };

    assert.equal(await commands.create(path, kMapKind, companions), "created");
    assert.deepEqual(created, [
      [
        "maps/world.voxelmap.json",
        null,
        {
          kind: "voxelmap",
          onConflict: "suffix",
          companions
        }
      ]
    ]);
    assert.deepEqual(errors, []);
    assert.equal(await commands.create(path, kMapKind, {}), null);
    assert.deepEqual(errors, ["Could not create \"world\": disk full"]);
  });

  test("duplicates an asset with the chosen companions, or reports the refusal", async() => {
    const { commands, calls, errors } = commandsFailingAt(1);
    const path = AssetPath.parse("maps/cave-2.voxelmap.json");
    const cave = {
      type: "asset",
      id: "map-cave",
      kind: "voxelmap",
      path: AssetPath.parse("maps/cave.voxelmap.json")
    } as const;

    assert.equal(await commands.duplicate(cave, path, ["blockset-cave"]), "copied");
    assert.deepEqual(calls, ["duplicate map-cave maps/cave-2.voxelmap.json blockset-cave"]);
    assert.equal(await commands.duplicate(cave, path, []), null);
    assert.deepEqual(errors, ["Could not duplicate \"cave.voxelmap.json\": disk full"]);
  });

  test("creates a folder, or reports the refusal", async() => {
    const { commands, calls, errors } = commandsFailingAt(1);
    const path = AssetPath.parse("maps/draft");

    assert.equal(await commands.createFolder(path), true);
    assert.deepEqual([calls, errors], [["createFolder maps/draft"], []]);
    assert.equal(await commands.createFolder(path), false);
    assert.deepEqual(errors, ["Could not create \"draft\": disk full"]);
  });

  test("renames the assets of every row in one list, then moves the folders", async() => {
    const { commands, lists, calls } = commandsFailingAt(-1);

    assert.equal(
      await commands.relocate([
        relocation("maps", "world/maps", 2),
        relocation("a.png", "world/a.png", 1, "asset"),
        relocation("models", "world/models", 1)
      ], "move"),
      null
    );

    assert.deepEqual(lists, ["rename 4"]);
    assert.deepEqual(calls.slice(4), [
      "moveFolder maps world/maps",
      "moveFolder models world/models"
    ]);
  });

  test("says how far a relocation went and returns the row that failed", async() => {
    const maps = relocation("maps", "worlds", 3);
    const old = relocation("maps/old", "old", 1);
    const nested = relocation("old", "maps/old", 1);
    const models = relocation("models", "world/models", 2);
    for (const [failAt, relocations, verb, failed, error] of [
      [2, [maps], "rename", maps, "Renamed 2 of 3 assets under \"maps\": disk full"],
      [2, [maps], "move", maps, "Moved 2 of 3 assets under \"maps\": disk full"],
      [0, [maps], "rename", maps, "Could not rename \"maps\" to \"worlds\": disk full"],
      [0, [old], "move", old, "Could not move \"old\" to the project root: disk full"],
      [0, [nested], "move", nested, "Could not move \"old\" to \"maps\": disk full"],
      [2, [old, models], "move", models, "Moved 2 of 3 assets: disk full"],
      [1, [old], "rename", null, "Could not finish renaming \"old\": disk full"],
      [1, [old], "move", null, "Could not finish moving \"old\": disk full"]
    ] as const) {
      const { commands, errors } = commandsFailingAt(failAt);

      assert.equal(await commands.relocate(relocations, verb), failed, error);
      assert.deepEqual(errors, [error]);
    }
  });

  test("moves the folders before the row that failed", async() => {
    const { commands, calls } = commandsFailingAt(1);

    await commands.relocate([
      relocation("maps", "world/maps", 1),
      relocation("models", "world/models", 1)
    ], "move");

    assert.deepEqual(calls.slice(2), ["moveFolder maps world/maps"]);
  });

  test("deletes the assets of a deletion in one list, then its folders", async() => {
    const { commands, lists, calls } = commandsFailingAt(-1);

    await commands.remove(kModel.planDeletion([folderId("maps")]), true);

    assert.deepEqual(lists, ["remove 3"]);
    assert.deepEqual(calls.slice(3), ["removeFolder maps"]);
  });

  test("says how many deletions went through, under a folder or not", async() => {
    for (const [failAt, nodeId, companions, error] of [
      [1, "asset:map-overworld", true, "Deleted 1 of 2 assets: disk full"],
      [1, folderId("maps"), true, "Deleted 1 of 3 assets under \"maps\": disk full"],
      [0, "asset:map-overworld", false, "Could not delete \"overworld.voxelmap.json\": disk full"]
    ] as const) {
      const { commands, calls, errors } = commandsFailingAt(failAt);

      await commands.remove(kModel.planDeletion([nodeId]), companions);

      assert.deepEqual(errors, [error]);
      assert.equal(calls.length, failAt + 1);
    }
  });

  test("names the folder whose removal fails and keeps deleting the others", async() => {
    const folders = ["drafts", "scratch"];
    const model = new AssetTreeModel([], {
      folders: folders.map((path) => AssetPath.parse(path))
    });
    const { commands, calls, errors } = commandsFailingAt(0);

    await commands.remove(model.planDeletion(folders.map(folderId)), false);

    assert.deepEqual(calls, ["removeFolder drafts", "removeFolder scratch"]);
    assert.deepEqual(errors, ["Could not delete \"drafts\": disk full"]);
  });

  test("downloads the stored file or the archive of an asset, or reports the failure", async(t) => {
    const saved: Promise<[name: string, type: string, content: string]>[] = [];
    let blob = new Blob();
    t.mock.method(URL, "createObjectURL", (next: Blob) => {
      blob = next;

      return "blob:asset";
    });
    t.mock.method(URL, "revokeObjectURL", () => undefined);
    t.mock.method(HTMLAnchorElement.prototype, "click", function click(this: HTMLAnchorElement) {
      const { download } = this;
      const { type } = blob;
      saved.push(blob.text().then((content) => [download, type, content]));
    });
    const { commands, errors } = commandsFailingAt(2);
    const asset = {
      type: "asset",
      id: "readme",
      kind: "text",
      path: AssetPath.parse("docs/README.md")
    } as const;

    await commands.download(asset);
    await commands.export(asset);
    await commands.download(asset);

    assert.deepEqual(await Promise.all(saved), [
      ["README.md", "", "readme"],
      ["README.zip", "application/zip", "readme archive"]
    ]);
    assert.deepEqual(errors, ["Could not download \"README.md\": disk full"]);
  });
});
