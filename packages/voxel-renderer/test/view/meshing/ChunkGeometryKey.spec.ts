// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BlockSurface,
  type BlockSurfaceOptions
} from "../../../src/document/blocks/BlockSurface.ts";
import { ChunkGeometryKey } from "../../../src/view/meshing/index.ts";

describe("ChunkGeometryKey", () => {
  it("encodes the default surface as the blockset id, any other one apart", () => {
    const surfaces: BlockSurfaceOptions[] = [
      {},
      { side: "double" },
      { alphaMode: "mask", alphaCutoff: 0.3 },
      { alphaMode: "mask", alphaCutoff: 0.4 },
      { alphaMode: "mask", alphaCutoff: 0.3, side: "front" },
      { alphaMode: "blend" },
      { alphaMode: "blend", side: "front" },
      { alphaMode: "blend", materialGroup: "gold" },
      { materialGroup: "gold" }
    ];
    const keys = surfaces.flatMap((options) => [false, true].map(
      (blended) => new ChunkGeometryKey("pack:atlas", new BlockSurface(options), blended)
    ));
    assert.equal(String(keys[0]), "pack:atlas");
    assert.equal(new Set(keys.map(String)).size, surfaces.length * 2);
    assert.ok(keys.every((key) => Object.isFrozen(key)));
    assert.equal(String(keys[2]), `pack:atlas:surface=${JSON.stringify(keys[2].surface)}`);
  });

  it("rejects a blockset id that would alias a surface key", () => {
    assert.throws(
      () => new ChunkGeometryKey("atlas:surface={}", new BlockSurface()),
      RangeError
    );
  });
});
