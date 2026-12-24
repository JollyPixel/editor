// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BlockShapeRegistry,
  BlockTextureLayout,
  resolveBlockDefinition,
  type BlockDefinition
} from "../../../src/document/blocks/index.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";

// CONSTANTS
const kShapes = BlockShapeRegistry.createDefault();

function createLayout(
  patch: Partial<BlockDefinition>,
  shapeId = "cube"
): BlockTextureLayout {
  const block = resolveBlockDefinition(makeBlockDef(1, shapeId, patch));

  return BlockTextureLayout.fromShape(block, kShapes.get(shapeId));
}

describe("BlockTextureLayout", () => {
  it("has no slot without a shape", () => {
    const layout = createLayout({ defaultTexture: { blocksetId: "atlas", col: 0, row: 0 } }, "missing");
    assert.deepEqual(layout.slots, []);
    assert.equal(layout.usesBlockset("atlas"), false);
    assert.deepEqual(layout.collectDrawnTileRects("atlas", 16), []);
  });

  it("collects the slots and the unique rects drawn from a blockset", () => {
    const layout = createLayout({
      defaultTexture: { blocksetId: "atlas", col: 0, row: 0 },
      faceTextures: {
        top: { blocksetId: "atlas", col: 1, row: 0, size: 32 },
        bottom: { blocksetId: "other", col: 5, row: 5 }
      }
    });
    assert.equal(layout.usesBlockset("other"), true);
    assert.equal(layout.usesBlockset("third"), false);
    assert.deepEqual(layout.slotsUsingBlockset("other").map(({ slot }) => slot), ["bottom"]);
    assert.deepEqual(layout.collectDrawnTileRects("atlas", 16), [
      { x: 0, y: 0, width: 16, height: 16 },
      { x: 16, y: 0, width: 32, height: 32 }
    ]);
  });

  it("reserves whole tiles, stretched by a sloped face, as footprints", () => {
    const layout = createLayout({
      defaultTexture: { blocksetId: "wood", col: 1, row: 0 },
      faceTextures: { top: { blocksetId: "wood", col: 0, row: 1 } }
    }, "ramp");
    assert.deepEqual(layout.collectTileFootprintRects("wood", 16), [
      { x: 0, y: 16, width: 16, height: 23 },
      { x: 16, y: 0, width: 16, height: 16 }
    ]);
    assert.deepEqual(layout.collectTileFootprintRects("stone", 16), []);
  });
});
