// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetPath } from "../../src/catalog/AssetPath.ts";
import {
  AssetTreeModel,
  type AssetLeafData,
  type AssetRelocation
} from "../../src/catalog/AssetTreeModel.ts";
import { AssetPathTakenError } from "../../src/catalog/errors/AssetPathTakenError.ts";
import { InvalidAssetNameError } from "../../src/catalog/errors/InvalidAssetNameError.ts";
import {
  folderId,
  kindEntry,
  kindSet,
  record
} from "../helpers/assets.ts";
import {
  COMPANION_EDGES,
  COMPANION_RECORDS,
  TREE_RECORDS,
  createCompanionModel,
  createDependencies
} from "../helpers/assetTree.ts";

// CONSTANTS
const kModel = new AssetTreeModel([
  ...TREE_RECORDS,
  record("stone", "pixelart", "textures/stone.pixelart")
]);
const kMaps = folderId("maps");
const kTextures = folderId("textures");
const kBlocks = folderId("textures/blocks");

function renames(
  relocation: AssetRelocation | null
): string[] | null {
  return relocation && relocation.renames.map(({ assetId, to }) => `${assetId} → ${to}`);
}

function movedInto(
  targetId: string,
  movedIds: string[],
  model = kModel
): Array<string[] | null> {
  return model.planMoves({
    movedIds,
    targetId,
    where: "inside"
  }).map(renames);
}

function ids(
  assets: readonly AssetLeafData[]
): string[] {
  return assets.map((asset) => asset.id);
}

describe("AssetTreeModel.planRename", () => {
  test("renames an asset in its folder and keeps its extension", () => {
    const relocation = kModel.planRename("asset:map-2", "tunnel");

    assert.partialDeepStrictEqual(relocation, {
      nodeId: "asset:map-2",
      type: "asset",
      from: AssetPath.parse("maps/cave.voxelmap.json"),
      to: AssetPath.parse("maps/tunnel.voxelmap.json")
    });
    assert.deepEqual(renames(relocation), ["map-2 → maps/tunnel.voxelmap.json"]);
  });

  test("renames every asset under a folder, but no sibling sharing its prefix", () => {
    const model = new AssetTreeModel([
      record("inside", "binary", "map/a.bin"),
      record("nested", "binary", "map/deep/a.bin"),
      record("outside", "binary", "maps/b.bin")
    ]);

    assert.deepEqual(renames(model.planRename(folderId("map"), "world")), [
      "inside → world/a.bin",
      "nested → world/deep/a.bin"
    ]);
  });

  test("covers the assets a kind filter hides under a folder", () => {
    const model = new AssetTreeModel([
      record("shown", "pixelart", "textures/a.pixelart"),
      record("hidden", "voxelmap", "textures/level.voxelmap.json")
    ], { kind: "pixelart" });

    assert.equal(model.has("asset:hidden"), false);
    assert.deepEqual(ids(model.planDeletion([kTextures]).assets), ["shown", "hidden"]);
    assert.deepEqual(renames(model.planRename(kTextures, "images")), [
      "shown → images/a.pixelart",
      "hidden → images/level.voxelmap.json"
    ]);
  });

  test("renames an empty folder without asset renames", () => {
    const model = new AssetTreeModel([], {
      folders: [AssetPath.parse("drafts")]
    });

    assert.partialDeepStrictEqual(model.planRename(folderId("drafts"), "levels"), {
      type: "folder",
      to: AssetPath.parse("levels"),
      renames: []
    });
  });

  test("names an asset by the rules of its kind", () => {
    const model = new AssetTreeModel([
      record("scene", "scene", "scenes/level.v2.scene.json"),
      record("notes", "text", "docs/notes.md")
    ], {
      kindRules: kindSet([
        kindEntry("scene", "Scene", [".scene.json"]),
        kindEntry("text", "Text", [".md", ".json"])
      ])
    });

    for (const [id, name, path] of [
      ["scene", "forest", "scenes/forest.scene.json"],
      ["scene", "forest.scene.json", "scenes/forest.scene.json"],
      ["scene", "forest.v3", "scenes/forest.v3.scene.json"],
      ["notes", "config.json", "docs/config.json"]
    ]) {
      assert.equal(model.planRename(`asset:${id}`, name)?.to.toString(), path);
    }
  });

  test("renames companions with their owner, and a companion alone", () => {
    const model = createCompanionModel();

    assert.deepEqual(renames(model.planRename("asset:map-overworld", "island")), [
      "map-overworld → maps/island.voxelmap.json",
      "blockset-overworld → maps/island.blockset.json"
    ]);
    assert.deepEqual(renames(model.planRename("asset:texture-hero", "skin")), [
      "texture-hero → models/skin.pixelart"
    ]);
  });

  test("returns null for an unknown node or an unchanged path, refuses an invalid name", () => {
    assert.equal(kModel.planRename("asset:unknown", "x"), null);
    assert.equal(kModel.planRename("asset:map-2", "cave"), null);
    assert.throws(() => kModel.planRename(kMaps, "a/b"), InvalidAssetNameError);
  });

  test("merges a folder into another, unless an asset or companion lands on a taken path", () => {
    const model = createCompanionModel([
      ...COMPANION_RECORDS,
      record("blockset-island", "blockset", "maps/island.blockset.json")
    ]);

    assert.deepEqual(renames(kModel.planRename(kMaps, "textures")), [
      "map-1 → textures/overworld.voxelmap.json",
      "map-2 → textures/cave.voxelmap.json"
    ]);
    assert.throws(
      () => model.planRename("asset:map-overworld", "island"),
      new AssetPathTakenError("maps/island.blockset.json")
    );
  });
});

describe("AssetTreeModel moves", () => {
  test("lands inside a folder, or in the folder of an above/below target", () => {
    for (const [targetId, where, folder] of [
      [kTextures, "inside", "textures"],
      [kBlocks, "below", "textures"],
      ["asset:readme", "above", ""],
      ["asset:map-1", "inside", undefined],
      ["asset:unknown", "above", undefined]
    ] as const) {
      assert.equal(kModel.dropFolder({ targetId, where })?.toString(), folder);
    }
  });

  test("accepts a move to another folder only, outside of the moved one", () => {
    for (const [movedId, targetId, where, accepted] of [
      ["asset:readme", kMaps, "inside", true],
      ["asset:readme", kMaps, "below", false],
      ["asset:readme", "asset:map-1", "inside", false],
      [kTextures, kBlocks, "inside", false],
      [kTextures, kTextures, "inside", false]
    ] as const) {
      const drop = { movedIds: [movedId], targetId, where };

      assert.equal(kModel.acceptsDrop(drop), accepted, `${movedId} ${where} ${targetId}`);
      assert.equal(kModel.planMoves(drop).length, Number(accepted));
    }
  });

  test("moves assets and whole folders, once when their folder moves with them", () => {
    assert.deepEqual(movedInto(kMaps, ["asset:readme", "asset:tex-a"]), [
      ["readme → maps/README.bin"],
      ["tex-a → maps/A.pixelart"]
    ]);
    assert.deepEqual(movedInto(kMaps, [kBlocks, "asset:tex-nested", "asset:unknown"]), [
      ["tex-nested → maps/blocks/stone.pixelart"]
    ]);
  });

  test("moves companions with their owner, once when both are moved", () => {
    assert.deepEqual(
      movedInto(kMaps, ["asset:texture-hero", "asset:model-hero"], createCompanionModel()),
      [["model-hero → maps/hero.voxelmodel.json", "texture-hero → maps/hero.pixelart"]]
    );
  });

  test("refuses the whole move when two assets land on one path or one is taken", () => {
    assert.throws(
      () => movedInto(kMaps, ["asset:stone", "asset:tex-nested"]),
      new AssetPathTakenError("maps/stone.pixelart")
    );
    assert.throws(
      () => movedInto(kTextures, ["asset:tex-nested"]),
      new AssetPathTakenError("textures/stone.pixelart")
    );
  });
});

describe("AssetTreeModel.planDeletion", () => {
  test("offers the companions of a deleted owner and who still references them", () => {
    const deletion = createCompanionModel().planDeletion(["asset:map-overworld"]);

    assert.deepEqual(ids(deletion.assets), ["map-overworld"]);
    assert.deepEqual(ids(deletion.companions), ["blockset-overworld"]);
    assert.deepEqual(deletion.dependents(false), []);
    assert.deepEqual(deletion.dependents(true), ["maps/cave.voxelmap.json"]);
    assert.deepEqual(ids(deletion.removals(true)), ["map-overworld", "blockset-overworld"]);
    assert.deepEqual(ids(deletion.removals(false)), ["map-overworld"]);
  });

  test("offers no companion or dependent the selection already deletes", () => {
    const deletion = createCompanionModel().planDeletion([kMaps, "asset:map-overworld"]);

    assert.deepEqual(
      ids(deletion.assets),
      ["map-overworld", "blockset-overworld", "map-cave"]
    );
    assert.deepEqual(deletion.companions, []);
    assert.deepEqual(deletion.dependents(true), []);
  });

  test("deletes nothing for an empty folder, but names it", () => {
    const drafts = AssetPath.parse("maps/drafts");
    const model = new AssetTreeModel(COMPANION_RECORDS, {
      dependencies: createDependencies(COMPANION_EDGES),
      folders: [drafts]
    });
    const deletion = model.planDeletion([folderId("maps/drafts"), "asset:unknown"]);

    assert.equal(deletion.isEmpty, true);
    assert.deepEqual(deletion.folders, [drafts]);
  });
});

describe("AssetTreeModel.vacantFolder", () => {
  test("names a new folder after a path no folder, asset or hidden asset holds", () => {
    const model = new AssetTreeModel(TREE_RECORDS, {
      kind: "voxelmap",
      folders: [AssetPath.parse("New folder")]
    });

    for (const [parent, name, vacant] of [
      ["", "New folder", "New folder 2"],
      ["", "maps", "maps 2"],
      ["", "README.bin", "README.bin 2"],
      ["", "textures", "textures 2"],
      ["", "levels", "levels"],
      ["maps", "New folder", "maps/New folder"]
    ]) {
      assert.equal(model.vacantFolder(AssetPath.parse(parent), name).toString(), vacant);
    }
  });
});
