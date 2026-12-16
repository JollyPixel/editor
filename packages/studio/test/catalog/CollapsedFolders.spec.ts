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

// CONSTANTS
const kCollapsed = new CollapsedFolders(["maps", "maps/caves", "sounds"]);

describe("CollapsedFolders", () => {
  test("reveals a folder by opening it and every folder above it", () => {
    assert.deepEqual(
      kCollapsed.reveal(AssetPath.parse("maps/caves")).paths,
      new Set(["sounds"])
    );
    assert.deepEqual(
      kCollapsed.reveal(AssetPath.parse("maps")).paths,
      new Set(["maps/caves", "sounds"])
    );
    assert.equal(kCollapsed.reveal(AssetPath.ROOT), kCollapsed);
  });

  test("follows a moved folder, keeping its old paths", () => {
    assert.deepEqual(
      kCollapsed.follow(AssetPath.parse("maps"), AssetPath.parse("world")).paths,
      new Set(["maps", "maps/caves", "sounds", "world", "world/caves"])
    );
  });

  test("forgets only the folders that left the catalog", () => {
    const before = new CatalogLayout([], ["maps", "maps/caves"]);
    const after = new CatalogLayout([], ["maps"]);

    assert.deepEqual(
      kCollapsed.forgetRemoved(before, after).paths,
      new Set(["maps", "sounds"])
    );
    assert.equal(kCollapsed.forgetRemoved(CatalogLayout.EMPTY, after), kCollapsed);
  });
});
