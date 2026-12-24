// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  blocksFromTileGrid,
  composeBlockId
} from "../../../src/document/blocks/index.ts";

// CONSTANTS
const kTerrain = {
  id: "terrain",
  cols: 4,
  rows: 2
};

describe("blocksFromTileGrid", () => {
  it("emits one block per tile, numbered from 1 in row-major order", () => {
    const blocks = [...blocksFromTileGrid(kTerrain)];
    assert.deepEqual(blocks.map((block) => block.id), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.deepEqual(blocks[4], {
      id: 5,
      name: "Block 5",
      shapeId: "cube",
      collidable: true,
      properties: {},
      faceTextures: {},
      defaultTexture: { blocksetId: "terrain", col: 0, row: 1 }
    });
    assert.deepEqual(blocks[7].defaultTexture, { blocksetId: "terrain", col: 3, row: 1 });
  });

  it("projects the ids into the blockset slot, up to the limit", () => {
    assert.deepEqual(
      Array.from(blocksFromTileGrid({ ...kTerrain, slot: 2 }, { limit: 2 }), (block) => block.id),
      [composeBlockId(2, 1), composeBlockId(2, 2)]
    );
    assert.equal([...blocksFromTileGrid({ cols: 32, rows: 32 })].length, 255);
  });

  it("names no blockset when the grid has no id and applies the overrides on top", () => {
    const [block] = blocksFromTileGrid({ cols: 1, rows: 1 }, {
      map: (blockId, col, row) => {
        return { name: `Tile ${blockId} ${col} ${row}`, collidable: false };
      }
    });
    assert.equal(block.name, "Tile 1 0 0");
    assert.equal(block.collidable, false);
    assert.deepEqual(block.defaultTexture, { col: 0, row: 0 });
  });
});
