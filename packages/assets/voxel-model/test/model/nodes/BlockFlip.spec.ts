// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BlockFlip } from "#src/model/nodes/BlockFlip.ts";

describe("BlockFlip", () => {
  test("combines two flips axis by axis, a flip on both sides cancelling out", () => {
    assert.deepEqual(
      BlockFlip.combine(
        { x: true, y: true, z: false },
        { x: false, y: true, z: true }
      ),
      { x: true, y: false, z: true }
    );
  });

  test("leaves a flip as it is when combined with none", () => {
    const flip = { x: false, y: true, z: false };

    assert.deepEqual(BlockFlip.combine(flip, BlockFlip.none), flip);
  });
});
