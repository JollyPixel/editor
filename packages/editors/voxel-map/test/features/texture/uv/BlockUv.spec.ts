// Import Node.js Dependencies
import {
  describe,
  it
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  BlockShapeRegistry,
  composeBlockId
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { BlockUv } from "../../../../src/features/texture/uv/BlockUv.ts";
import { createBlock } from "../../../helpers/blockSources.ts";

// CONSTANTS
const kCube = BlockShapeRegistry.createDefault().get("cube");

describe("BlockUv", () => {
  it("names its region after the block's id inside its blockset, and reads it back", () => {
    const defaultTexture = { blocksetId: "stone", col: 1, row: 0 };
    const uv = new BlockUv(createBlock({ id: composeBlockId(3, 4), defaultTexture }), kCube, 16);
    const region = uv.region();

    assert.deepEqual([uv.regionId, region.id, region.state], ["block-4", "block-4", "stacked"]);
    assert.deepEqual(uv.apply(region).defaultTexture, defaultTexture);
    assert.equal(BlockUv.sameRegion(region, uv.region()), true);
    assert.equal(BlockUv.sameRegion(region, uv.freeRegion()), false);
  });

  it("knows the blocksets its shape samples", () => {
    const uv = new BlockUv(
      createBlock({ defaultTexture: { blocksetId: "stone", col: 0, row: 0 } }),
      kCube,
      16
    );

    assert.equal(uv.textured, true);
    assert.equal(uv.layout.usesBlockset("stone"), true);
    assert.equal(uv.layout.usesBlockset("wood"), false);
    assert.equal(new BlockUv(createBlock({}), kCube, 16).textured, false);
  });
});
