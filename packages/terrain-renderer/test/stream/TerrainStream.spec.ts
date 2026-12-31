// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ChunkCoord,
  OVERVIEW_SAMPLE_COUNT,
  TerrainModel,
  TerrainStream
} from "#src/index.ts";
import { buildHeights } from "../helpers/terrain.ts";

// CONSTANTS
const kSide = 12;
const kMaxInFlight = 32;

describe("TerrainStream", () => {
  test("asks for a bounded batch of chunks, more as each one arrives, and drops those left behind", () => {
    const { terrain, pointsOfInterest } = new TerrainModel();
    for (let index = 0; index < kSide ** 2; index++) {
      const coord = new ChunkCoord(index % kSide, Math.floor(index / kSide));
      terrain.addUnloadedChunk(coord, new Float32Array(OVERVIEW_SAMPLE_COUNT));
    }
    const requested: ChunkCoord[] = [];
    const dropped: ChunkCoord[] = [];
    const stream = new TerrainStream(terrain, pointsOfInterest);
    stream.connect({
      subscribe: (coords) => requested.push(...coords),
      unsubscribe: (coords) => dropped.push(...coords),
      read: async() => []
    });
    stream.follow(new ChunkCoord(6, 6));
    assert.equal(requested.length, kMaxInFlight);

    for (const coord of requested) {
      stream.received(coord, { heights: buildHeights(0) });
      assert.ok(requested.filter((other) => !terrain.has(other)).length <= kMaxInFlight);
    }
    assert.ok(terrain.size > kMaxInFlight);

    stream.follow(new ChunkCoord(100, 100));
    assert.equal(terrain.size, 0);
    assert.deepEqual(dropped, requested);
  });
});
