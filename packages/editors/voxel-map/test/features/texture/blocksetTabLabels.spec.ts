// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import { BlocksetEntry } from "@jolly-pixel/asset.voxel-map/runtime";

// Import Internal Dependencies
import { blocksetTabLabels } from "../../../src/features/texture/blocksetTabLabels.ts";
import { TERRAIN_BLOCKSET } from "../../helpers/mapBlocksets.ts";

describe("blocksetTabLabels", () => {
  it("gives the tile size after the name of the tab, and flags an unlinked blockset", () => {
    for (const [assetId, tooltip] of [
      ["asset-stone", "16px tiles"],
      [null, "Unlinked texture · 16px tiles"]
    ]) {
      assert.deepEqual(
        blocksetTabLabels(new BlocksetEntry({ ...TERRAIN_BLOCKSET, tileSize: 16 }, assetId, "stone")),
        {
          name: "stone",
          tooltip
        }
      );
    }
  });
});
