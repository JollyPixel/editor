// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { AssetPath } from "../../src/catalog/AssetPath.ts";
import { PendingAssets } from "../../src/catalog/PendingAssets.ts";

describe("PendingAssets", () => {
  test("hands its draft over once, and only for the row that shows it", () => {
    const pending = new PendingAssets();
    const uploadId = pending.add(AssetPath.parse("maps/cave.voxelmap.json"), "Adding…");
    const draftId = pending.draft({
      path: AssetPath.parse("maps/new.voxelmap.json"),
      kind: "voxelmap",
      icon: "file",
      status: "Creating",
      prepare: async() => null
    });

    assert.equal(pending.takeDraft(uploadId), null);
    assert.equal(pending.takeDraft(draftId)?.path.toString(), "maps/new.voxelmap.json");
    assert.equal(pending.takeDraft(draftId), null);
  });
});
