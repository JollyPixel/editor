// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import {
  BlockDraft,
  DEFAULT_BLOCK_NAME
} from "../../../../src/features/blocks/dialogs/BlockDraft.ts";

// CONSTANTS
const kTexture = {
  blocksetId: "terrain",
  col: 0,
  row: 0
};

describe("BlockDraft", () => {
  const draft = BlockDraft.create("terrain");

  it("starts as a named cube on the first tile of the given blockset", () => {
    assert.equal(draft.size, undefined);
    assert.deepEqual(draft.toDefinition(7), {
      id: 7,
      name: DEFAULT_BLOCK_NAME,
      shapeId: "cube",
      defaultTexture: kTexture
    });
  });

  it("changes one field at a time into a new draft", () => {
    const sized = draft.with({ size: 64 });

    assert.equal(sized.with({ name: "  Stone  " }).size, 64);
    assert.equal(draft.size, undefined);
    assert.deepEqual(
      sized.toDefinition(1, { col: 3, row: 2 }).defaultTexture,
      { ...kTexture, col: 3, row: 2, size: 64 }
    );
  });

  it("trims the name, and falls back to the default name and blockset", () => {
    assert.equal(draft.with({ name: "  Stone  " }).toDefinition(1).name, "Stone");

    const unnamed = draft.with({ name: "   ", blocksetId: "" }).toDefinition(1);
    assert.equal(unnamed.name, DEFAULT_BLOCK_NAME);
    assert.deepEqual(unnamed.defaultTexture, {
      ...kTexture,
      blocksetId: undefined
    });
  });

  it("resolves into a renderable preview block", () => {
    const { shapeId, collidable, faceTextures, defaultTexture } = draft
      .with({ shapeId: "stair" })
      .preview();

    assert.deepEqual(
      [shapeId, collidable, faceTextures, defaultTexture],
      ["stair", true, {}, kTexture]
    );
  });
});
