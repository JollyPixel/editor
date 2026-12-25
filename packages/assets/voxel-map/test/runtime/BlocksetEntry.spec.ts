// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { blocksetAsset } from "#src/asset/blockset.ts";
import { BlocksetEntry } from "#src/runtime/BlocksetEntry.ts";

// CONSTANTS
const kStone = { id: "stone", slot: 1, asset: blocksetAsset("asset-stone"), tileSize: 16 };

describe("BlocksetEntry", () => {
  it("compares entries by asset, label and every definition field, whatever the key order", () => {
    const entry = new BlocksetEntry(kStone, "asset-stone", "stone");
    const reordered = Object.fromEntries(Object.entries(kStone).reverse()) as typeof kStone;

    assert.equal(entry.equals(new BlocksetEntry(reordered, "asset-stone", "stone")), true);
    assert.equal(entry.equals(new BlocksetEntry(kStone, "asset-stone", "granite")), false);
    assert.equal(entry.equals(new BlocksetEntry(kStone, null, "stone")), false);
    for (const change of [
      { id: "granite" },
      { slot: 2 },
      { src: "stone.png" },
      { asset: blocksetAsset("asset-granite") },
      { asset: { id: "asset-stone", kind: "texture" } },
      { tileSize: 32 },
      { cols: 4 },
      { rows: 4 }
    ]) {
      const other = new BlocksetEntry({ ...kStone, ...change }, "asset-stone", "stone");
      assert.equal(entry.equals(other), false, JSON.stringify(change));
    }
  });

  it("labels a linked blockset with its asset name and an unlinked one with its id", () => {
    const entries = BlocksetEntry.resolveAll([
      kStone,
      { id: "external", src: "textures/blockset.png", tileSize: 16 },
      { id: "unknown", asset: blocksetAsset("asset-missing") },
      { id: "map", asset: blocksetAsset("map-1") }
    ], [
      { id: "map-1", kind: "voxelmap", path: "maps/overworld.voxelmap.json" },
      { id: "asset-stone", kind: "blockset", path: "blocksets/granite.blockset.json" }
    ]);

    assert.deepEqual(
      entries.map(({ id, assetId, label, linked }) => [id, assetId, label, linked]),
      [
        ["stone", "asset-stone", "granite", true],
        ["external", null, "external", false],
        ["unknown", null, "unknown", false],
        ["map", null, "map", false]
      ]
    );
    assert.equal(entries[0].ownsBlockId(0x10001), true);
    assert.equal(entries[0].ownsBlockId(1), false);
  });
});
