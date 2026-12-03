// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CoarseLevels } from "../../../src/view/chunks/CoarseLevels.ts";

// CONSTANTS
const kChunkSize = 4;
const kFocus = { x: 2, y: 0, z: 2 };

describe("CoarseLevels", () => {
  it("picks the coarsest level whose node centre lies past its distance", () => {
    const levels = CoarseLevels.from([4, 8]);

    assert.equal(levels.levelAt(1, 0, kFocus, kChunkSize), 0);
    assert.equal(levels.levelAt(4, 0, kFocus, kChunkSize), 1);
    assert.equal(levels.levelAt(8, 0, kFocus, kChunkSize), 2);
  });

  it("keeps a selected column coarse half a chunk inside its distance", () => {
    const levels = CoarseLevels.from([4]);
    const focus = { x: 5, y: 0, z: 4 };

    assert.equal(levels.levelAt(4, 0, focus, kChunkSize), 0);
    assert.equal(levels.levelAt(4, 0, focus, kChunkSize, () => true), 1);
  });
});
