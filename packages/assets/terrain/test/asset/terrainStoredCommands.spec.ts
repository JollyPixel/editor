// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { FoldedAsset } from "@jolly-pixel/asset-server/testing";
import {
  ChunkCoord,
  encodeHeightBytes
} from "@jolly-pixel/terrain.renderer";
import { encodeBase64 } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { terrainAssetKind } from "#src/index.ts";
import {
  heights,
  networkCommand,
  tileHeights
} from "../helpers/terrain.ts";

function legacyStoredCommand(
  command: object
): unknown {
  return JSON.parse(JSON.stringify(
    command,
    (_key, value: unknown) => (value instanceof Uint8Array ? encodeBase64(value) : value)
  ));
}

describe("terrain stored commands", () => {
  test("replay folds chunk and patch commands stored with base64 bytes", () => {
    const asset = new FoldedAsset(terrainAssetKind());
    const tile = encodeHeightBytes(tileHeights(7));

    for (const command of [
      networkCommand({ action: "chunk-added", x: 1, z: 0, heights: heights(3) }),
      networkCommand({ action: "heights-patched", tiles: [{ x: 1, z: 0, tile: 0, heights: tile }] })
    ]) {
      asset.command(legacyStoredCommand(command));
    }

    const chunk = asset.state.terrain.chunk(new ChunkCoord(1, 0));
    assert.ok(chunk);
    assert.deepEqual([chunk.sample(0, 0), chunk.sample(32, 32)], [7, 3]);
  });
});
