// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetPath } from "../../src/catalog/AssetPath.ts";
import { InvalidAssetNameError } from "../../src/catalog/errors/InvalidAssetNameError.ts";

// CONSTANTS
const kOverworld = AssetPath.parse("maps/overworld.voxelmap.json");

describe("AssetPath", () => {
  test("parses a source into segments, the empty source being the root", () => {
    assert.deepEqual(kOverworld.segments, ["maps", "overworld.voxelmap.json"]);
    assert.equal(kOverworld.name, "overworld.voxelmap.json");
    assert.equal(kOverworld.parent.toString(), "maps");
    assert.equal(kOverworld.parent.parent.isRoot, true);
    assert.equal(AssetPath.parse("").isRoot, true);
    assert.equal(AssetPath.ROOT.parent, AssetPath.ROOT);
  });

  test("splits a name at its first dot, a leading dot excluded", () => {
    for (const [source, stem, extension] of [
      ["maps/overworld.voxelmap.json", "overworld", ".voxelmap.json"],
      [".gitkeep", ".gitkeep", ""],
      ["README", "README", ""]
    ]) {
      const path = AssetPath.parse(source);

      assert.deepEqual([path.stem, path.extension], [stem, extension]);
    }
  });

  test("matches the longest of the given extensions its name ends in", () => {
    for (const [source, matched] of [
      ["maps/cave.voxelmap.json", ".voxelmap.json"],
      ["config.json", ".json"],
      ["png/README", null],
      ["", null]
    ] as const) {
      assert.equal(
        AssetPath.parse(source).matchExtension([".json", ".voxelmap.json", ".png"]),
        matched,
        source
      );
    }
  });

  test("renames within the same folder, keeping the extension once when asked", () => {
    assert.equal(kOverworld.withName("brick").toString(), "maps/brick");
    for (const [name, renamed] of [
      ["cave", "maps/cave.voxelmap.json"],
      ["cave.voxelmap.json", "maps/cave.voxelmap.json"],
      ["cave.json", "maps/cave.json.voxelmap.json"]
    ]) {
      assert.equal(kOverworld.withNameKeepingExtension(name).toString(), renamed);
    }
    assert.equal(AssetPath.parse("README").withNameKeepingExtension("NOTES").toString(), "NOTES");
  });

  test("refuses empty, reserved, separated or extension-only names", () => {
    for (const name of ["", ".", "..", "a/b", "a\\b"]) {
      assert.throws(() => kOverworld.withName(name), InvalidAssetNameError, name);
    }
    assert.throws(
      () => kOverworld.withNameKeepingExtension(".voxelmap.json"),
      InvalidAssetNameError
    );
  });

  test("is under a strict ancestor only, not a sibling sharing its prefix", () => {
    const path = AssetPath.parse("maps/cave/a.bin");

    assert.deepEqual(
      ["maps", "", "maps/cave/a.bin", "map"].map((folder) => path.isUnder(AssetPath.parse(folder))),
      [true, true, false, false]
    );
  });

  test("rebases a prefix, leaves outside paths untouched, and moves under another folder", () => {
    const from = AssetPath.parse("textures");
    const to = AssetPath.parse("art/textures");

    for (const [source, rebased] of [
      ["textures/blocks/stone", "art/textures/blocks/stone"],
      ["textures", "art/textures"],
      ["maps/a", "maps/a"]
    ]) {
      assert.equal(AssetPath.parse(source).rebase(from, to).toString(), rebased);
    }
    assert.ok(
      AssetPath.parse("maps/a.bin")
        .moveUnder(to)
        .equals(AssetPath.parse("art/textures/a.bin"))
    );
  });
});
