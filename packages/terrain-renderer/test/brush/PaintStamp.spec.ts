// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BrushDisc,
  BrushShape,
  ChunkCoord,
  PaintStamp,
  SPLAT_CHANNELS,
  SPLAT_TEXEL_COUNT,
  SplatTexels,
  Terrain
} from "#src/index.ts";

describe("PaintStamp", () => {
  test("a stamp paints more at its centre than near its edge, and only on known chunks", () => {
    const terrain = new Terrain();
    terrain.addChunk(new ChunkCoord(0, 0));

    const patches = new PaintStamp(new BrushDisc(
      { x: 63, z: 10 },
      new BrushShape({ radius: 4, strength: 0.5, falloff: "linear" })
    ), 6).patches(terrain);

    assert.deepEqual(patches.map(({ tile }) => tile.chunk.key), ["0,0"]);
    const { weights } = patches[0].splat;
    function at(localX: number, localZ: number): number {
      return weights[((localZ % 32) * 32 + localX % 32) * SPLAT_CHANNELS + 1];
    }
    assert.ok(at(125, 20) > at(119, 20));
    assert.equal(at(100, 20), 0);
  });

  test("a stamp over a chunk border paints the tiles on both sides from their current splat", () => {
    const terrain = new Terrain();
    terrain.addChunk(new ChunkCoord(0, 0), { splat: SplatTexels.uniform(SPLAT_TEXEL_COUNT, 3) });
    terrain.addChunk(new ChunkCoord(1, 0));

    const patches = new PaintStamp(new BrushDisc(
      { x: 64, z: 8 },
      new BrushShape({ radius: 2, strength: 1, falloff: "constant" })
    ), 7).patches(terrain);

    assert.deepEqual(patches.map(({ tile }) => tile.key).sort(), ["0,0:3", "1,0:0"]);
    const left = patches.find(({ tile }) => tile.key === "0,0:3")?.splat;
    assert.ok(left);
    assert.deepEqual([left.indices[0], left.weights[0]], [3, 255]);
  });
});
