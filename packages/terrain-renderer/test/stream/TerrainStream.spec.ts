// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TerrainPointsOfInterest } from "#src/model/TerrainPointsOfInterest.ts";
import {
  TerrainStream,
  type ChunkSource
} from "#src/stream/TerrainStream.ts";
import { CHUNK_SAMPLE_COUNT } from "#src/terrain/chunk/TerrainChunk.ts";
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { OVERVIEW_SAMPLE_COUNT } from "#src/terrain/grid/overviewGrid.ts";
import { Terrain } from "#src/terrain/Terrain.ts";

// CONSTANTS
const kSide = 12;
const kMaxInFlight = 32;

describe("TerrainStream", () => {
  test("asks for a bounded batch of chunks, and for more as each one arrives", () => {
    const terrain = new Terrain();
    for (let z = 0; z < kSide; z++) {
      for (let x = 0; x < kSide; x++) {
        terrain.addUnloadedChunk(new ChunkCoord(x, z), new Float32Array(OVERVIEW_SAMPLE_COUNT));
      }
    }
    const requests: ChunkCoord[][] = [];
    const source: ChunkSource = {
      subscribe: (coords) => requests.push([...coords]),
      unsubscribe: () => undefined,
      read: async() => []
    };
    const stream = new TerrainStream(terrain, new TerrainPointsOfInterest());
    stream.connect(source);
    stream.follow(new ChunkCoord(6, 6));

    assert.equal(requests.length, 1);
    assert.equal(requests[0].length, kMaxInFlight);

    let delivered = 0;
    while (delivered < requests.flat().length) {
      const coord = requests.flat()[delivered++];
      stream.received(coord, { heights: new Float32Array(CHUNK_SAMPLE_COUNT) });
      const inFlight = requests.flat().filter((requested) => !terrain.has(requested)).length;
      assert.ok(inFlight <= kMaxInFlight);
    }

    assert.ok(terrain.size > kMaxInFlight);
  });
});
