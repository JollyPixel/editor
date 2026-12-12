// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { AssetKindEntry } from "../../../src/catalog/AssetKindSet.ts";
import { AssetPath } from "../../../src/catalog/AssetPath.ts";
import {
  AssetTreeModel,
  assetNodeId,
  folderNodeId,
  type AssetLeafData,
  type AssetRelocation
} from "../../../src/catalog/AssetTreeModel.ts";
import { commandsFailingAt } from "../../helpers/assetCommands.ts";
import { createCompanionModel } from "../../helpers/assetTree.ts";

// CONSTANTS
const kMaps = folderNodeId(AssetPath.parse("maps"));
const kMapKind: AssetKindEntry = {
  kind: "voxelmap",
  label: "Voxel map",
  extension: ".voxelmap.json",
  extensions: [".voxelmap.json"]
};

function createRelocation(
  from: string,
  to: string,
  count: number
): AssetRelocation {
  return {
    nodeId: folderNodeId(AssetPath.parse(from)),
    type: "folder",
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
    const { commands, created, errors } = commandsFailingAt(-1);

    const assetId = await commands.create(
      AssetPath.parse("maps/world.voxelmap.json"),
      kMapKind,
      { blockset: "shared-blockset" }
    );

    assert.equal(assetId, "created");
    assert.deepEqual(created, [[
      "maps/world.voxelmap.json",
      null,
      {
        kind: "voxelmap",
        onConflict: "suffix",
        companions: { blockset: "shared-blockset" }
      }
    ]]);
    assert.deepEqual(errors, []);
  });

  test("reports a create the catalog refuses", async() => {
    const { commands, errors } = commandsFailingAt(0);

    const path = AssetPath.parse("world.voxelmap.json");

    assert.equal(await commands.create(path, kMapKind, {}), null);
    assert.deepEqual(errors, ['Could not create "world": disk full']);
  });

  test("says how many renames of a folder went through and returns it", async() => {
    const { commands, errors } = commandsFailingAt(2);
    const relocation = createRelocation("maps", "worlds", 3);

    assert.equal(await commands.relocate([relocation], "rename"), relocation);
    assert.deepEqual(errors, ['Renamed 2 of 3 assets under "maps": disk full']);
  });

  test("counts every asset of a move of several rows", async() => {
    const { commands, errors, calls } = commandsFailingAt(2);
    const failed = createRelocation("models", "world/models", 2);

    assert.equal(
      await commands.relocate([createRelocation("maps", "world/maps", 1), failed], "move"),
      failed
    );
    assert.deepEqual(errors, ["Moved 2 of 3 assets: disk full"]);
    assert.strictEqual(calls.at(-1), "moveFolder maps world/maps");
  });

  test("renames the assets of every row in one list", async() => {
    const { commands, lists, calls } = commandsFailingAt(-1);

    await commands.relocate([
      createRelocation("maps", "world/maps", 2),
      createRelocation("models", "world/models", 1)
    ], "move");

    assert.deepEqual(lists, ["rename 3"]);
    assert.deepEqual(calls.slice(3), [
      "moveFolder maps world/maps",
      "moveFolder models world/models"
    ]);
  });

  test("deletes the assets of a deletion in one list", async() => {
    const { commands, lists } = commandsFailingAt(-1);

    await commands.remove(createCompanionModel().planDeletion([kMaps]), true);

    assert.deepEqual(lists, ["remove 3"]);
  });

  test("names the project root when a move there fails", async() => {
    const { commands, errors } = commandsFailingAt(0);

    await commands.relocate([createRelocation("maps/old", "old", 1)], "move");

    assert.deepEqual(errors, ['Could not move "old" to the project root: disk full']);
  });

  test("says how many deletions went through, under a folder or not", async() => {
    const model = createCompanionModel();
    const owner = commandsFailingAt(1);
    await owner.commands.remove(
      model.planDeletion([assetNodeId("map-overworld")]),
      true
    );
    const folder = commandsFailingAt(1);
    await folder.commands.remove(model.planDeletion([kMaps]), true);

    assert.deepEqual(owner.errors, ["Deleted 1 of 2 assets: disk full"]);
    assert.deepEqual(folder.errors, ['Deleted 1 of 3 assets under "maps": disk full']);
  });

  test("downloads the stored file of an asset under its name, or reports the failure", async(t) => {
    const blobs: Blob[] = [];
    const names: string[] = [];
    t.mock.method(URL, "createObjectURL", (blob: Blob) => {
      blobs.push(blob);

      return "blob:asset";
    });
    t.mock.method(URL, "revokeObjectURL", () => undefined);
    t.mock.method(HTMLAnchorElement.prototype, "click", function click(this: HTMLAnchorElement) {
      names.push(this.download);
    });
    const { commands, errors } = commandsFailingAt(1);
    const asset: AssetLeafData = {
      type: "asset",
      id: "readme",
      kind: "text",
      path: AssetPath.parse("docs/README.md")
    };

    await commands.download(asset);
    await commands.download(asset);

    assert.deepEqual(names, ["README.md"]);
    assert.equal(await blobs[0]?.text(), "readme");
    assert.deepEqual(errors, ['Could not download "README.md": disk full']);
  });

  test("creates a folder, or reports the refusal", async() => {
    const created = commandsFailingAt(-1);
    const refused = commandsFailingAt(0);

    assert.equal(await created.commands.createFolder(AssetPath.parse("maps/draft")), true);
    assert.equal(await refused.commands.createFolder(AssetPath.parse("maps/draft")), false);
    assert.deepEqual(created.calls, ["createFolder maps/draft"]);
    assert.deepEqual(refused.errors, ['Could not create "draft": disk full']);
  });

  test("moves a folder once its assets are renamed", async() => {
    const { commands, calls } = commandsFailingAt(-1);

    assert.equal(
      await commands.relocate([createRelocation("maps", "worlds", 1)], "rename"),
      null
    );
    assert.deepEqual(calls, [
      "rename maps-0",
      "moveFolder maps worlds"
    ]);
  });

  test("reports an unfinished folder move without undoing its renames", async() => {
    const { commands, errors } = commandsFailingAt(1);

    assert.equal(
      await commands.relocate([createRelocation("maps", "worlds", 1)], "rename"),
      null
    );
    assert.deepEqual(errors, ['Could not finish renaming "maps": disk full']);
  });

  test("leaves the folders alone when an asset moves", async() => {
    const { commands, calls } = commandsFailingAt(-1);
    const relocation: AssetRelocation = {
      ...createRelocation("maps/a.png", "a.png", 1),
      type: "asset"
    };

    await commands.relocate([relocation], "move");

    assert.deepEqual(calls, ["rename maps/a.png-0"]);
  });

  test("deletes the folders of a deletion after their assets", async() => {
    const { commands, calls } = commandsFailingAt(-1);
    const deletion = createCompanionModel().planDeletion([kMaps]);

    await commands.remove(deletion, false);

    assert.strictEqual(calls.length, deletion.assets.length + 1);
    assert.strictEqual(calls.at(-1), "removeFolder maps");
  });

  test("names the folder whose removal fails", async() => {
    const drafts = AssetPath.parse("drafts");
    const model = new AssetTreeModel([], { folders: [drafts] });
    const { commands, errors } = commandsFailingAt(0);

    await commands.remove(model.planDeletion([folderNodeId(drafts)]), false);

    assert.deepEqual(errors, ['Could not delete "drafts": disk full']);
  });

  test("keeps deleting the other folders when one removal fails", async() => {
    const drafts = AssetPath.parse("drafts");
    const scratch = AssetPath.parse("scratch");
    const model = new AssetTreeModel([], { folders: [drafts, scratch] });
    const { commands, calls, errors } = commandsFailingAt(0);

    await commands.remove(
      model.planDeletion([folderNodeId(drafts), folderNodeId(scratch)]),
      false
    );

    assert.deepEqual(calls, [
      "removeFolder drafts",
      "removeFolder scratch"
    ]);
    assert.deepEqual(errors, ['Could not delete "drafts": disk full']);
  });
});
