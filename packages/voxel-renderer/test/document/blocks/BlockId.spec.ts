// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  AIR_BLOCK_ID,
  composeBlockId,
  isAir,
  decodeLocalBlockId,
  MAX_LOCAL_BLOCK_ID,
  MAX_BLOCKSET_SLOT,
  decodeBlocksetSlot
} from "../../../src/document/blocks/index.ts";
import { MAX_BLOCK_ID } from "../../../src/document/world/index.ts";

describe("BlockId", () => {
  it("reserves 0 for air", () => {
    assert.equal(AIR_BLOCK_ID, 0);
    assert.deepEqual([0, 1, -1].map(isAir), [true, false, false]);
  });

  it("composes a slot and a local id a voxel can store, and splits them back", () => {
    assert.equal(composeBlockId(0, 7), 7);
    for (const [slot, localId] of [[1, 1], [3, 500], [MAX_BLOCKSET_SLOT, MAX_LOCAL_BLOCK_ID]]) {
      const blockId = composeBlockId(slot, localId);
      assert.ok(blockId <= MAX_BLOCK_ID);
      assert.deepEqual([decodeBlocksetSlot(blockId), decodeLocalBlockId(blockId)], [slot, localId]);
    }
  });

  it("rejects a slot or local id out of range", () => {
    for (const [slot, localId] of [
      [-1, 1],
      [MAX_BLOCKSET_SLOT + 1, 1],
      [0.5, 1],
      [0, AIR_BLOCK_ID],
      [0, MAX_LOCAL_BLOCK_ID + 1],
      [0, 1.5]
    ]) {
      assert.throws(() => composeBlockId(slot, localId), RangeError, `${slot}, ${localId}`);
    }
  });
});
