// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { quadDiagonal } from "#src/terrain/grid/quadDiagonal.ts";
import { surfaceHeight } from "#src/terrain/surface/surfaceHeight.ts";
import { hills } from "../../helpers/hills.ts";

describe("surfaceHeight", () => {
  test("passes through every sample and splits each quad along its diagonal", () => {
    const terrain = hills();
    const chunk = terrain.chunk(new ChunkCoord(1, 0));
    assert.ok(chunk);
    for (const [localX, localZ] of [[0, 0], [7, 30], [63, 50]]) {
      const x = CHUNK_SAMPLES + localX;
      const h00 = chunk.height(localX, localZ);
      const h10 = terrain.sampleAt(x + 1, localZ);
      const h01 = terrain.sampleAt(x, localZ + 1);
      const h11 = terrain.sampleAt(x + 1, localZ + 1);
      const centre = quadDiagonal(x, localZ) === "main" ? (h00 + h11) / 2 : (h10 + h01) / 2;

      assert.equal(surfaceHeight(terrain, x, localZ), h00);
      const height = surfaceHeight(terrain, x + 0.5, localZ + 0.5);
      assert.ok(height !== null);
      assert.ok(Math.abs(height - centre) < 1e-6);
    }
  });

  test("the last quad before empty ground repeats the chunk's outer samples", () => {
    const terrain = hills();
    const chunk = terrain.chunk(new ChunkCoord(0, 1));
    assert.ok(chunk);
    const z = CHUNK_SAMPLES + 20;

    assert.equal(surfaceHeight(terrain, CHUNK_SAMPLES - 0.5, z), chunk.height(CHUNK_SAMPLES - 1, 20));
    assert.equal(surfaceHeight(terrain, CHUNK_SAMPLES + 0.5, z), null);
  });
});
