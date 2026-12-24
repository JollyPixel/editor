// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  previewRevision,
  type PreviewRevisionCatalog
} from "../../src/catalog/previewRevision.ts";

function findRevision(
  assetId: string,
  revisions: Record<string, string>
): string {
  return previewRevision({
    record: (id: string) => (id in revisions ? { revision: revisions[id] } : undefined),
    dependencies: {
      transitiveDependencies: (id: string) => (id === "model" ? [{ id: "texture" }] : [])
    }
  } as unknown as PreviewRevisionCatalog, assetId);
}

describe("previewRevision", () => {
  test("keys an asset on its own revision and those of its dependencies", () => {
    for (const [assetId, revisions, expected] of [
      ["texture", { texture: "t1" }, "t1"],
      ["model", { model: "r1", texture: "t1" }, "r1 texture@t1"],
      ["model", { model: "r1", texture: "t2" }, "r1 texture@t2"],
      ["model", {}, " texture@"]
    ] as const) {
      assert.equal(findRevision(assetId, revisions), expected);
    }
  });
});
