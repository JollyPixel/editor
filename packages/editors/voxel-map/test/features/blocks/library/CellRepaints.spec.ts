// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CellRepaints,
  type CellLook
} from "../../../../src/features/blocks/library/CellRepaints.ts";

// CONSTANTS
const kCells = [
  {
    block: { id: 1 },
    mesh: "first"
  },
  {
    block: { id: 2 },
    mesh: "second"
  }
];
const kRange = {
  first: 0,
  last: 1
};

function still(): CellLook {
  return "still";
}

describe("CellRepaints", () => {
  it("paints each still cell once", () => {
    const repaints = new CellRepaints<string>();

    assert.deepEqual([...repaints.due(kCells, kRange, still)], [
      {
        index: 0,
        mode: "still"
      },
      {
        index: 1,
        mode: "still"
      }
    ]);
    assert.deepEqual([...repaints.due(kCells, kRange, still)], []);
  });

  it("paints a forgotten cell again", () => {
    const repaints = new CellRepaints<string>();
    Array.from(repaints.due(kCells, kRange, still));

    repaints.forget(1);

    assert.deepEqual([...repaints.due(kCells, kRange, still)], [
      {
        index: 1,
        mode: "still"
      }
    ]);
  });
});
