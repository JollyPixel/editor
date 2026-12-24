// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  decodeChunk,
  encodeChunk,
  type ChunkCells
} from "../../../src/document/serialization/chunks/chunkEncoding.ts";
import {
  decodeDenseRuns,
  encodeDenseRuns
} from "../../../src/document/serialization/chunks/denseRuns.ts";
import {
  decodeSparseCells,
  encodeSparseCells
} from "../../../src/document/serialization/chunks/sparseCells.ts";

function randomChunk(
  cellCount: number,
  fill: number
): ChunkCells {
  let state = cellCount + 1;
  function random(): number {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;

    return state / 2 ** 32;
  }
  const cells = Uint32Array.from({ length: cellCount }, (_, cell) => cell)
    .filter(() => random() < fill);

  return {
    cells,
    values: cells.map(() => 1 + Math.floor(random() * 3))
  };
}

describe("chunk encodings", () => {
  it("restore a chunk of any size and density", () => {
    for (const size of [1, 16, 32]) {
      const cellCount = size ** 3;
      for (const fill of [0, 0.05, 0.6, 1]) {
        const chunk = randomChunk(cellCount, fill);
        const sparse = encodeSparseCells(chunk);
        const label = `size ${size} filled at ${fill}`;
        assert.deepEqual(decodeDenseRuns(encodeDenseRuns(chunk, cellCount)), chunk, label);
        assert.deepEqual(decodeSparseCells(sparse.gaps, sparse.runs), chunk, label);
        assert.deepEqual(decodeChunk(encodeChunk(chunk, cellCount)), chunk, label);
      }
    }
  });
});
