// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import * as root from "#src/index.ts";
import * as client from "#src/network/client.ts";
import * as server from "#src/network/server.ts";

test("each entry point exports its own API, and the root no browser sync", () => {
  const entries: [entry: object, names: string[]][] = [
    [root, ["ASSET_KINDS", "pixelArtAssetKind", "PixelArtState"]],
    [
      client,
      [
        "createPixelArtAsset",
        "isPixelCommandAction",
        "pixelArtDocumentKind",
        "PixelCollaboration",
        "PixelCursorSync",
        "PixelStrokeGhostSync",
        "PixelSyncClient",
        "SelectionGhostSync",
        "SyncedPixelDocument",
        "UVGhostSync"
      ]
    ],
    [server, ["applyPixelCommand", "isPixelCommandAction", "pixelCommandSchemas", "uvLayoutSchema"]]
  ];
  for (const [entry, names] of entries) {
    assert.deepEqual(names.filter((name) => !(name in entry)), []);
  }
  assert.equal("PixelSyncClient" in root, false);
});
