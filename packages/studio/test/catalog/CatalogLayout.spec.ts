// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetPath } from "../../src/catalog/AssetPath.ts";
import { CatalogLayout } from "../../src/catalog/CatalogLayout.ts";
import { CollapsedFolders } from "../../src/catalog/CollapsedFolders.ts";
import { record } from "../helpers/assets.ts";

// CONSTANTS
const kCave = record("map-cave", "voxelmap", "maps/cave.voxelmap.json");
const kHero = record("model-hero", "voxelmodel", "models/hero.voxelmodel.json");
const kFolders = ["maps", "models"];

describe("CatalogLayout", () => {
  test("matches the same records and folders in any order, whatever their revision", () => {
    const layout = new CatalogLayout([kCave, kHero], kFolders);

    assert.ok(layout.matches([kHero, { ...kCave, revision: "a2" }], ["models", "maps"]));
  });

  test("detects a changed, added or removed record or folder", () => {
    const layout = new CatalogLayout([kCave, kHero], kFolders);

    for (const [change, records, folders] of [
      ["moved", [{ ...kCave, path: "maps/den.voxelmap.json" }, kHero], kFolders],
      ["retyped", [{ ...kCave, kind: "zone" }, kHero], kFolders],
      ["removed", [kCave], kFolders],
      ["added", [kCave, kHero, record("den", "voxelmap", "den.voxelmap.json")], kFolders],
      ["folder removed", [kCave, kHero], ["maps"]],
      ["folder added", [kCave, kHero], [...kFolders, "props"]]
    ] as const) {
      assert.equal(layout.matches(records, folders), false, change);
    }
  });

  test("has the folders listed and those its records sit under", () => {
    const layout = new CatalogLayout([kCave], ["props"]);

    assert.deepEqual(
      ["props", "maps", "map", "models"].map((folder) => layout.hasFolder(folder)),
      [true, true, false, false]
    );
  });
});

describe("CollapsedFolders", () => {
  const collapsed = new CollapsedFolders(["maps", "maps/caves", "sounds"]);

  test("reveals a folder by opening it and every folder above it", () => {
    assert.deepEqual(
      collapsed.reveal(AssetPath.parse("maps/caves")).paths,
      new Set(["sounds"])
    );
    assert.deepEqual(
      collapsed.reveal(AssetPath.parse("maps")).paths,
      new Set(["maps/caves", "sounds"])
    );
    assert.equal(collapsed.reveal(AssetPath.ROOT), collapsed);
  });

  test("follows a moved folder, keeping its old paths", () => {
    assert.deepEqual(
      collapsed.follow(AssetPath.parse("maps"), AssetPath.parse("world")).paths,
      new Set(["maps", "maps/caves", "sounds", "world", "world/caves"])
    );
  });

  test("forgets only the folders that left the catalog", () => {
    const after = new CatalogLayout([], ["maps"]);

    assert.deepEqual(
      collapsed.forgetRemoved(new CatalogLayout([], ["maps", "maps/caves"]), after).paths,
      new Set(["maps", "sounds"])
    );
    assert.equal(collapsed.forgetRemoved(CatalogLayout.EMPTY, after), collapsed);
  });
});
