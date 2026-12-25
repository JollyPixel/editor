// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import {
  BlockShapeRegistry,
  type BlockDefinition,
  type TileRect
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { TileOccupancy } from "../../../src/features/blocksets/TileOccupancy.ts";
import { findBlocksReferencingBlockset } from "../../../src/features/blocksets/blockTextureTiles.ts";
import { tileSizeSegments } from "../../../src/features/blocksets/tileSizes.ts";
import {
  atlasTile,
  createBlock
} from "../../helpers/blockSources.ts";

// CONSTANTS
const kShapes = BlockShapeRegistry.createDefault();
const kOther = {
  ...atlasTile(5, 5),
  blocksetId: "other"
};

function rect(
  x: number,
  y: number,
  width: number,
  height = width
): TileRect {
  return {
    x,
    y,
    width,
    height
  };
}

describe("TileOccupancy", () => {
  it("collects the unique footprints of one blockset, spans of sloped faces included", () => {
    const blocks = [
      createBlock({ defaultTexture: atlasTile(1) }),
      createBlock({ id: 2, defaultTexture: atlasTile(1) }),
      createBlock({ id: 3, defaultTexture: kOther }),
      createBlock({ id: 4, shapeId: "ramp", faceTextures: { top: atlasTile(0, 1) } })
    ];

    assert.deepEqual(
      TileOccupancy.collect(blocks, (id) => kShapes.get(id), "atlas", 16).rects,
      [rect(16, 0, 16), rect(0, 16, 16, 23)]
    );
  });

  it("finds the first free tile, the top-left one in an empty or full atlas", () => {
    const cases: [string, TileRect[], number, number, number][] = [
      ["empty", [], 16, 64, 0],
      ["fits between", [rect(16, 0, 16)], 32, 64, 2],
      ["full", [rect(0, 0, 32)], 16, 32, 0]
    ];

    for (const [title, rects, size, side, col] of cases) {
      assert.deepEqual(
        new TileOccupancy(16, rects).firstFree(size, { width: side, height: side }),
        {
          col,
          row: 0
        },
        title
      );
    }
  });
});

describe("findBlocksReferencingBlockset", () => {
  it("measures every tile a block reads from the blockset, and skips the other blocks", () => {
    const cases: [string, Partial<BlockDefinition>, TileRect[] | null][] = [
      ["default", { defaultTexture: atlasTile(0) }, [rect(0, 0, 16)]],
      [
        "face only",
        { defaultTexture: kOther, faceTextures: { top: atlasTile(2, 1) } },
        [rect(32, 16, 16)]
      ],
      [
        "default and face",
        { defaultTexture: atlasTile(0), faceTextures: { top: atlasTile(1), bottom: kOther } },
        [rect(0, 0, 16), rect(16, 0, 16)]
      ],
      ["sized", { defaultTexture: { ...atlasTile(1), size: 32 } }, [rect(16, 0, 32)]],
      ["another blockset", { defaultTexture: kOther }, null],
      ["no texture", {}, null]
    ];

    for (const [title, patch, rects] of cases) {
      const block = createBlock(patch);
      const found = findBlocksReferencingBlockset([block], (id) => kShapes.get(id), "atlas", 16);

      assert.deepEqual(
        found.map((entry) => [entry.block, entry.rects]),
        rects === null ? [] : [[block, rects]],
        title
      );
    }
  });
});

it("tileSizeSegments lists the power-of-two sizes and a current size outside them", () => {
  const sizes = [8, 16, 32, 64, 128, 256];

  assert.deepEqual(tileSizeSegments().map(({ value }) => value), sizes);
  assert.deepEqual(tileSizeSegments(1024).map(({ value }) => value), [...sizes, 1024]);
  assert.equal(tileSizeSegments(32)[2].label, "32");
});
