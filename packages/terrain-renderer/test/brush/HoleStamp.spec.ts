// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  CHUNK_SAMPLES,
  ChunkCoord,
  resampleHeights,
  Terrain,
  HoleStamp
} from "#src/index.ts";

function stampAndWrite(
  terrain: Terrain,
  stamp: HoleStamp
): string[] {
  const patches = stamp.patches(terrain);
  for (const { tile, holes } of patches) {
    terrain.writeHoleTile(tile, holes);
  }

  return patches.map(({ tile }) => tile.key);
}

function holesAround(
  terrain: Terrain,
  x: number,
  z: number
): string[] {
  const found: string[] = [];
  for (let quadZ = z - 4; quadZ <= z + 4; quadZ++) {
    for (let quadX = x - 4; quadX <= x + 4; quadX++) {
      const chunk = terrain.chunk(ChunkCoord.containing(quadX, quadZ));
      if (chunk === undefined) {
        continue;
      }
      const origin = chunk.coord.originSample;
      if (chunk.holes.isHole(quadX - origin.x, quadZ - origin.z)) {
        found.push(`${quadX},${quadZ}`);
      }
    }
  }

  return found;
}

describe("HoleStamp", () => {
  test("cuts the quads whose centre lies inside the radius, across chunks, and fill clears them", () => {
    const terrain = new Terrain();
    terrain.addChunk(new ChunkCoord(0, 0));
    terrain.addChunk(new ChunkCoord(1, 0));
    const centre = { x: CHUNK_SAMPLES, z: 10 };

    const cut = stampAndWrite(terrain, new HoleStamp(centre, 1.2, "cut"));
    assert.deepEqual(holesAround(terrain, CHUNK_SAMPLES, 10), ["63,9", "64,9", "63,10", "64,10"]);
    assert.equal(cut.length, 2);
    assert.deepEqual(stampAndWrite(terrain, new HoleStamp(centre, 1.2, "cut")), []);

    stampAndWrite(terrain, new HoleStamp(centre, 1.2, "fill"));
    assert.deepEqual(holesAround(terrain, CHUNK_SAMPLES, 10), []);
  });

  test("on a x4 chunk a stamp cuts the quads of its own grid", () => {
    const terrain = new Terrain();
    const coord = new ChunkCoord(0, 0);
    terrain.addChunk(coord);
    terrain.changeTier(coord, resampleHeights(terrain, coord, 4));

    stampAndWrite(terrain, new HoleStamp({ x: 10.125, z: 10.125 }, 0.1, "cut"));

    const chunk = terrain.chunk(coord);
    assert.ok(chunk);
    const { holes } = chunk;
    assert.deepEqual([holes.isHole(40, 40), holes.isHole(41, 40), chunk.holeAt(10, 10)], [
      true,
      false,
      true
    ]);
  });

  test("the part of a stamp over empty ground changes nothing", () => {
    const terrain = new Terrain();
    terrain.addChunk(new ChunkCoord(0, 0));

    const changed = stampAndWrite(terrain, new HoleStamp({ x: 0, z: 0 }, 1, "cut"));

    assert.equal(changed.length, 1);
    assert.deepEqual(holesAround(terrain, 0, 0), ["0,0"]);
  });
});
