// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ShareLinkRow } from "../../src/shares/ShareLinkRow.ts";

describe("ShareLinkRow", () => {
  test("lists the newest link first, even when its asset or creator is gone", () => {
    const rows = ShareLinkRow.newestFirst([
      {
        id: "old",
        token: "token-1",
        assetId: "map-1",
        createdBy: "alice",
        createdAt: Date.UTC(2026, 9, 11, 12),
        expiresAt: Date.UTC(2026, 9, 18, 12)
      },
      {
        id: "new",
        token: "token-2",
        assetId: "deleted",
        createdBy: "bob",
        createdAt: Date.UTC(2026, 9, 12, 12),
        expiresAt: null
      }
    ], {
      asset: (assetId) => (assetId === "map-1" ?
        {
          path: "maps/overworld.voxelmap.json",
          kind: "voxelmap"
        } :
        undefined),
      username: (accountId) => (accountId === "alice" ? "Alice" : undefined),
      baseUrl: "http://studio.local/projects/demo/"
    });

    assert.deepEqual(rows.map((row) => {
      return { ...row };
    }), [
      {
        id: "new",
        asset: "Deleted asset",
        kind: null,
        url: "http://studio.local/projects/demo/view/token-2",
        creator: "a removed account",
        created: "Oct 12, 2026",
        expires: "Never expires"
      },
      {
        id: "old",
        asset: "maps/overworld.voxelmap.json",
        kind: "voxelmap",
        url: "http://studio.local/projects/demo/view/token-1",
        creator: "Alice",
        created: "Oct 11, 2026",
        expires: "Expires Oct 18, 2026"
      }
    ]);
  });
});
