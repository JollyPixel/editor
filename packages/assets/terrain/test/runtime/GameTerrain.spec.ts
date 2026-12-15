// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ChunkCoord,
  TerrainView,
  type TerrainReader
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { GameTerrain } from "#src/runtime/GameTerrain.ts";
import { packedStrip } from "../helpers/packedTerrain.ts";

function loadedChunks(
  terrain: TerrainReader
): number[] {
  return Array.from(terrain.chunks(), ({ coord }) => coord.x).sort((left, right) => left - right);
}

describe("GameTerrain", () => {
  it("loads the chunks around each viewer and unloads the ones left behind", () => {
    const game = new GameTerrain(packedStrip(40), new Map());
    const near = game.open();
    const far = game.open();
    const detach = near.attach(new TerrainView(near.terrain, { changes: near.changes }));
    assert.deepEqual(loadedChunks(near.terrain), []);

    near.follow(new ChunkCoord(0, 0));
    far.follow(new ChunkCoord(39, 0));
    assert.deepEqual(loadedChunks(near.terrain), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
    assert.deepEqual(loadedChunks(far.terrain), [31, 32, 33, 34, 35, 36, 37, 38, 39]);
    assert.equal(near.terrain.chunk(new ChunkCoord(1, 0))?.holes.empty, false);

    near.follow(new ChunkCoord(20, 0));
    assert.equal(near.terrain.has(new ChunkCoord(0, 0)), false);
    assert.equal(near.terrain.knows(new ChunkCoord(0, 0)), true);
    assert.equal(near.terrain.has(new ChunkCoord(20, 0)), true);
    detach();
  });
});
