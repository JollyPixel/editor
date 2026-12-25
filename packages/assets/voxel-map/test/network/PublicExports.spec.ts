// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import * as root from "#src/index.ts";
import * as client from "#src/network/client.ts";
import * as server from "#src/network/server.ts";

test("each entry point exports its own API, and the root no browser sync", () => {
  const entries: [entry: object, names: string[]][] = [
    [
      root,
      [
        "BLOCKSET_ASSET",
        "blocksetAssetKind",
        "blocksetFileFromPng",
        "BlocksetState",
        "voxelMapAssetKind",
        "VoxelMapState"
      ]
    ],
    [
      client,
      [
        "BLOCKSET_KIND",
        "blocksetAsset",
        "blocksetDocumentKind",
        "BlocksetSyncClient",
        "createBlocksetAsset",
        "SyncedBlockset",
        "VoxelEdits",
        "voxelHistoryRegistration",
        "voxelMapDocumentKind",
        "VoxelSyncClient"
      ]
    ],
    [server, ["BLOCKSET_COMMAND_RULES", "blocksetCommandProtocol", "VOXEL_COMMAND_RULES"]]
  ];
  for (const [entry, names] of entries) {
    assert.deepEqual(names.filter((name) => !(name in entry)), []);
  }
  assert.equal("VoxelSyncClient" in root, false);
  assert.equal("BlocksetSyncClient" in root, false);
});
