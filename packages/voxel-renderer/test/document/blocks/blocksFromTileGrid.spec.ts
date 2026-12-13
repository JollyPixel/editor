// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  blocksFromTileGrid,
  composeBlockId
} from "../../../src/document/blocks/index.ts";
import type { ResolvedBlocksetDefinition } from "../../../src/document/blocksets/index.ts";

// CONSTANTS
const kTerrain: ResolvedBlocksetDefinition = {
  id: "terrain",
  src: "/assets/terrain.png",
  tileSize: 16,
  cols: 4,
  rows: 2
};

describe("blocksFromTileGrid", () => {
  it("emits one block per tile, numbered from 1 in row-major order", () => {
    const blocks = Array.from(
      blocksFromTileGrid(kTerrain)
    );

    assert.equal(blocks.length, 8);
    assert.equal(blocks[0].id, 1);
    assert.ok(blocks.every((block) => block.collidable));
    assert.deepEqual(blocks[0].defaultTexture, {
      blocksetId: "terrain",
      col: 0,
      row: 0
    });
    const definition = blocks.at(-1);
    assert.ok(definition);
    assert.deepEqual(definition.defaultTexture, {
      blocksetId: "terrain",
      col: 3,
      row: 1
    });
  });

  it("projects the ids into the blockset slot", () => {
    const blocks = Array.from(
      blocksFromTileGrid({ ...kTerrain, slot: 2 }, { limit: 2 })
    );

    assert.deepEqual(
      blocks.map((block) => block.id),
      [composeBlockId(2, 1), composeBlockId(2, 2)]
    );
  });

  it("names no blockset when the grid has no id", () => {
    const [block] = blocksFromTileGrid({ cols: 1, rows: 1 });

    assert.equal(block.id, 1);
    assert.deepEqual(block.defaultTexture, { col: 0, row: 0 });
  });

  it("stops at the requested limit", () => {
    const blocks = Array.from(
      blocksFromTileGrid(kTerrain, { limit: 3 })
    );
    assert.equal(
      blocks.length,
      3
    );
  });

  it("applies overrides on top of the generated definition", () => {
    const [block] = blocksFromTileGrid(kTerrain, {
      limit: 1,
      map: (blockId) => {
        return {
          name: `Tile ${blockId}`,
          collidable: false
        };
      }
    });

    assert.equal(block.name, "Tile 1");
    assert.equal(block.collidable, false);
    assert.deepEqual(block.defaultTexture, {
      blocksetId: "terrain",
      col: 0,
      row: 0
    });
  });
});
