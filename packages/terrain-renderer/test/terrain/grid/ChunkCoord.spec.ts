// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  ChunkCoord
} from "#src/terrain/grid/ChunkCoord.ts";

describe("ChunkCoord", () => {
  test("the origin sample is the chunk's corner in world samples", () => {
    const coord = new ChunkCoord(-2, 3);

    assert.deepEqual({ ...coord.originSample }, { x: -2 * CHUNK_SAMPLES, z: 3 * CHUNK_SAMPLES });
  });

  test("the origin sample is one frozen object", () => {
    const coord = new ChunkCoord(1, 1);

    assert.equal(coord.originSample, coord.originSample);
    assert.equal(Object.isFrozen(coord.originSample), true);
  });
});
