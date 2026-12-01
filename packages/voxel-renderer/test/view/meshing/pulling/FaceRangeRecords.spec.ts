// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FaceDirectionRanges,
  FaceRangeRecords
} from "../../../../src/view/meshing/index.ts";

// CONSTANTS
const kIndexedRecordWords = 5;

function ranges(
  faces: number
): FaceDirectionRanges {
  return FaceDirectionRanges.fromCounts([faces, 0, 0, 0, 0, 0, 0]);
}

function everyFaceRecord(): number {
  const records: number[] = [];
  ranges(1).selectFacing(["both", "both", "both"], records);

  return records[0];
}

function everyFaceDraw(
  pool: FaceRangeRecords,
  slot: number
): number[] {
  const start = pool.byteOffset(slot, everyFaceRecord()) /
    Uint32Array.BYTES_PER_ELEMENT;

  return Array.from(
    pool.attribute.array.subarray(start, start + kIndexedRecordWords)
  );
}

describe("FaceRangeRecords", () => {
  it("keeps every chunk's records at its offset when the buffer grows", () => {
    const pool = new FaceRangeRecords(2);
    const first = pool.attribute;
    const slots = [1, 2, 3, 4, 5].map((faces) => pool.allocate(ranges(faces)));

    assert.notEqual(pool.attribute, first);
    slots.forEach((slot, index) => {
      assert.deepEqual(everyFaceDraw(pool, slot), [6, index + 1, 0, 0, 0]);
    });
  });

  it("hands a released slot to the next chunk", () => {
    const pool = new FaceRangeRecords(4);
    pool.allocate(ranges(1));
    const released = pool.allocate(ranges(2));
    pool.allocate(ranges(3));

    pool.release(released);
    const reused = pool.allocate(ranges(7));

    assert.equal(reused, released);
    assert.deepEqual(everyFaceDraw(pool, reused), [6, 7, 0, 0, 0]);
  });
});
