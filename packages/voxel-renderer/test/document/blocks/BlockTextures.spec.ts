// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BlockTextures,
  resolveBlockDefinition
} from "../../../src/document/blocks/index.ts";

// CONSTANTS
const kBlock = resolveBlockDefinition({
  id: 1,
  name: "block",
  shapeId: "cube",
  faceTextures: {
    top: { blocksetId: "b", col: 1, row: 0 },
    "front.1": { blocksetId: "b", col: 2, row: 0 },
    "top.1": { blocksetId: "b", col: 3, row: 0 }
  },
  defaultTexture: { col: 0, row: 0 }
});
const kTextures = BlockTextures.fromBlock(kBlock);
const kNoTextures = new BlockTextures({});

describe("BlockTextures", () => {
  it("iterates the face references then the default texture", () => {
    assert.deepEqual([...kTextures], [
      { blocksetId: "b", col: 1, row: 0 },
      { blocksetId: "b", col: 2, row: 0 },
      { blocksetId: "b", col: 3, row: 0 },
      { col: 0, row: 0 }
    ]);
    assert.ok(Object.isFrozen(kTextures));
  });

  it("resolves a slot from its own tile, its base slot, then the default texture", () => {
    const span = { u: 1, v: Math.SQRT2 };
    const unit = { u: 1, v: 1 };
    for (const [slot, col, expectedSpan] of [
      ["top", 1, span],
      ["top.1", 3, span],
      ["front.1", 2, span],
      ["top.2", 1, span],
      ["back", 0, unit]
    ] as const) {
      assert.equal(kTextures.resolveSlotTexture(slot)?.col, col, slot);
      assert.deepEqual(kTextures.resolveSlotSpan(slot, span), expectedSpan, slot);
    }
    assert.equal(kNoTextures.resolveSlotTexture("top"), undefined);
  });

  it("maps every reference, or returns itself when nothing changes", () => {
    assert.equal(kTextures.map((ref) => ref), kTextures);
    const moved = kTextures.map((ref) => {
      return { ...ref, col: ref.col + 1 };
    });
    assert.deepEqual(Array.from(moved, (ref) => ref.col), [2, 3, 4, 1]);
  });

  it("fills the default blockset into the references without one", () => {
    assert.equal(kTextures.withDefaultBlockset(null), kTextures);
    assert.deepEqual(kTextures.blocksetIds(), ["b"]);
    assert.deepEqual(kTextures.withDefaultBlockset("a").blocksetIds(), ["b", "a"]);
  });

  it("writes its textures into a copy of the block, unless they are its own", () => {
    assert.equal(kTextures.createTexturedBlock(kBlock), kBlock);
    const { defaultTexture, ...rest } = kBlock;
    assert.deepEqual(kTextures.withDefaultBlockset("a").createTexturedBlock(kBlock), {
      ...rest,
      defaultTexture: { ...defaultTexture, blocksetId: "a" }
    });
    assert.deepEqual(kBlock.defaultTexture, { col: 0, row: 0 });
    assert.deepEqual(kNoTextures.createTexturedBlock(kBlock), { ...rest, faceTextures: {} });
  });

  it("sets the size on every reference and reads it from the default one, else the first", () => {
    const sized = kTextures.withTileSize(64);
    assert.ok([...sized].every((ref) => ref.size === 64));
    assert.equal(sized.size, 64);
    assert.equal(kTextures.size, undefined);
    assert.equal(new BlockTextures({ top: { col: 0, row: 0, size: 8 } }).size, 8);
    assert.equal(kNoTextures.size, undefined);
  });

  it("tells whether a rescale keeps every reference of the blockset on the tile grid", () => {
    const rescale = { blocksetId: "b", from: 16, to: 32 };
    const onGrid = new BlockTextures({
      top: { blocksetId: "b", col: 2, row: 4 },
      back: { blocksetId: "c", col: 1, row: 1 }
    });
    assert.equal(onGrid.canRescaleOnGrid(rescale), true);
    assert.equal(kTextures.canRescaleOnGrid(rescale), false);
  });
});
