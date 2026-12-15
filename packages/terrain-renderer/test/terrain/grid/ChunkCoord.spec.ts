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

  test("rings hold the chunks at one square distance, and the centre alone at 0", () => {
    const centre = new ChunkCoord(2, -1);

    assert.deepEqual([...centre.ring(0)].map(({ key }) => key), [centre.key]);
    assert.deepEqual(
      [...centre.ring(1)].map(({ key }) => key),
      ["1,-2", "2,-2", "3,-2", "1,-1", "3,-1", "1,0", "2,0", "3,0"]
    );
  });

  test("a chunk reaches those inside a circle around it, its edge included", () => {
    const centre = new ChunkCoord(0, 0);

    assert.equal(centre.reaches(new ChunkCoord(3, 4), 5), true);
    assert.equal(centre.reaches(new ChunkCoord(4, 4), 5), false);
  });

  test("the origin sample is one frozen object", () => {
    const coord = new ChunkCoord(1, 1);

    assert.equal(coord.originSample, coord.originSample);
    assert.equal(Object.isFrozen(coord.originSample), true);
  });
});
