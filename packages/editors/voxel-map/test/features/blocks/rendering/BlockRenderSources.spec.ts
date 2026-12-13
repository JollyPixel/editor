// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  BLOCK_PIECE_EMPTY_GROUP,
  type BlockDefinition
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import {
  createBlock,
  texturedSources
} from "../../../helpers/blockSources.ts";

// CONSTANTS
const kCubeSlots = ["right", "left", "top", "bottom", "front", "back"];
const kPainted = {
  blocksetId: "atlas",
  col: 0,
  row: 0
};
const kBlank = {
  blocksetId: "atlas",
  col: 1,
  row: 0
};

describe("BlockRenderSources.createPieces", () => {
  const pieces = texturedSources().createPieces();

  it("lists every slot of an untextured block as empty", () => {
    assert.deepEqual(pieces.findEmptySlots(createBlock({})), kCubeSlots);
  });

  it("lists nothing for a painted block", () => {
    assert.deepEqual(pieces.findEmptySlots(createBlock({ defaultTexture: kPainted })), []);
  });

  it("probes the atlas pixels for the slots mapped to a blank tile", () => {
    const block = createBlock({
      defaultTexture: kPainted,
      faceTextures: { top: kBlank, bottom: kBlank }
    });

    assert.deepEqual(pieces.findEmptySlots(block), ["top", "bottom"]);
    const geometry = pieces.buildGeometry(block);
    assert.ok(geometry);
    assert.equal(
      geometry.groups[2].materialIndex,
      BLOCK_PIECE_EMPTY_GROUP
    );
  });

  it("lists nothing for an unknown shape", () => {
    assert.deepEqual(
      pieces.findEmptySlots(
        createBlock({ shapeId: "unknown" as BlockDefinition["shapeId"] })
      ),
      []
    );
  });
});
