// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BrushDisc,
  BrushShape,
  CHUNK_SAMPLE_COUNT,
  CHUNK_SAMPLES,
  ChunkCoord,
  FlattenRelief,
  HEIGHT_RANGE,
  HeightStamp,
  RaiseRelief,
  Ramp,
  resampleHeights,
  SmoothRelief,
  Terrain,
  TerraceRelief,
  type BrushShapeOptions,
  type Relief,
  type SamplePoint,
  type TilePatch
} from "#src/index.ts";

function flatTerrain(
  ...chunks: Array<[x: number, z: number, height: number]>
): Terrain {
  const terrain = new Terrain();
  for (const [x, z, height] of chunks) {
    terrain.addChunk(new ChunkCoord(x, z), { heights: new Float32Array(CHUNK_SAMPLE_COUNT).fill(height) });
  }

  return terrain;
}

function disc(
  centre: SamplePoint,
  options: Partial<BrushShapeOptions> = {}
): BrushDisc {
  return new BrushDisc(centre, new BrushShape({
    radius: 4,
    strength: 1,
    falloff: "smooth",
    ...options
  }));
}

function stampAndWrite(
  terrain: Terrain,
  footprint: BrushDisc,
  relief: Relief
): TilePatch[] {
  const patches = new HeightStamp(footprint, relief).patches(terrain);
  for (const { tile, heights } of patches) {
    terrain.writeTile(tile, heights);
  }

  return patches;
}

describe("HeightStamp", () => {
  test("raise lifts the centre fully, fades to the radius and returns only the tiles it changed", () => {
    const terrain = flatTerrain([0, 0, 0]);
    const patches = stampAndWrite(
      terrain,
      disc({ x: 40, z: 40 }, { strength: 0.5, falloff: "linear" }),
      new RaiseRelief(2)
    );

    assert.deepEqual(patches.map(({ tile }) => tile.key), ["0,0:10"]);
    assert.equal(terrain.sampleAt(40, 40), 1);
    assert.equal(terrain.sampleAt(42, 40), 0.5);
    assert.equal(terrain.sampleAt(44, 40), 0);
    assert.equal(terrain.sampleAt(38, 38), Math.fround(1 - Math.hypot(2, 2) / 4));
  });

  test("a stamp across a chunk edge writes both chunks and drops the part over empty ground", () => {
    const terrain = flatTerrain([0, 0, 0], [1, 0, 0]);
    const patches = stampAndWrite(
      terrain,
      disc({ x: CHUNK_SAMPLES, z: 0 }, { radius: 6, falloff: "constant" }),
      new RaiseRelief(3)
    );

    assert.deepEqual(patches.map(({ tile }) => tile.key).sort(), ["0,0:3", "1,0:0"]);
    assert.equal(terrain.sampleAt(CHUNK_SAMPLES - 6, 0), 3);
    assert.equal(terrain.sampleAt(CHUNK_SAMPLES + 6, 0), 3);
  });

  test("a stamp on a x2 chunk writes its own grid, and the x1 chunk beside it only within reach", () => {
    const terrain = flatTerrain([0, 0, 0], [1, 0, 0]);
    const fine = new ChunkCoord(1, 0);
    terrain.changeTier(fine, resampleHeights(terrain, fine, 2));
    const patches = stampAndWrite(
      terrain,
      disc({ x: CHUNK_SAMPLES, z: 0 }, { radius: 0.75, falloff: "constant" }),
      new RaiseRelief(2)
    );

    const chunk = terrain.chunk(fine);
    assert.ok(chunk);
    assert.deepEqual(patches.map(({ tile }) => `${tile.key}@${tile.tier}`), ["1,0:0@2"]);
    assert.deepEqual(
      [chunk.sample(1, 1), chunk.sample(2, 0), terrain.sampleAt(CHUNK_SAMPLES - 1, 0)],
      [2, 0, 0]
    );
  });

  test("terrace steps blend from soft slopes to flat ledges, below zero as above", () => {
    const soft = new TerraceRelief(2, 0);
    const flat = new TerraceRelief(2, 1);

    assert.deepEqual(
      [0.5, 1, 1.5].map((height) => height + soft.delta({ height })),
      [0.3125, 1, 1.6875]
    );
    assert.deepEqual(
      [0.5, 1.5, -0.5, -1.5].map((height) => height + flat.delta({ height })),
      [0, 2, 0, -2]
    );
  });

  test("a full terrace stamp moves each sample onto its step", () => {
    const terrain = new Terrain();
    const heights = new Float32Array(CHUNK_SAMPLE_COUNT);
    for (let index = 0; index < heights.length; index++) {
      heights[index] = (index % CHUNK_SAMPLES) * 0.25;
    }
    terrain.addChunk(new ChunkCoord(0, 0), { heights });
    stampAndWrite(
      terrain,
      disc({ x: 8, z: 8 }, { radius: 6, falloff: "constant" }),
      new TerraceRelief(2, 1)
    );

    assert.deepEqual([5, 6, 7, 9, 10].map((x) => terrain.sampleAt(x, 8)), [2, 2, 2, 2, 2]);
    assert.deepEqual([3, 11, 13].map((x) => terrain.sampleAt(x, 8)), [0, 2, 4]);
  });

  test("smooth on a x2 chunk averages the neighbours half a metre away", () => {
    const terrain = new Terrain();
    const coord = new ChunkCoord(0, 0);
    const heights = new Float32Array(128 * 128);
    heights[10 * 128 + 10] = 8;
    heights[10 * 128 + 11] = 8;
    terrain.addChunk(coord, { heights });
    stampAndWrite(
      terrain,
      disc({ x: 5, z: 5 }, { radius: 0.1, falloff: "constant" }),
      new SmoothRelief()
    );

    const chunk = terrain.chunk(coord);
    assert.ok(chunk);
    assert.equal(chunk.sample(10, 10), 3);
  });

  test("lowering stops at the height range", () => {
    const terrain = flatTerrain([0, 0, HEIGHT_RANGE.min + 1]);
    stampAndWrite(terrain, disc({ x: 8, z: 8 }), new RaiseRelief(-5));

    assert.equal(terrain.sampleAt(8, 8), HEIGHT_RANGE.min);
  });

  test("flatten moves samples toward the target by their weight", () => {
    const terrain = flatTerrain([0, 0, 10]);
    stampAndWrite(terrain, disc({ x: 20, z: 20 }, { falloff: "linear" }), new FlattenRelief(2));

    assert.equal(terrain.sampleAt(20, 20), 2);
    assert.equal(terrain.sampleAt(22, 20), 6);
    assert.equal(terrain.sampleAt(24, 20), 10);
  });

  test("smooth pulls a spike toward its neighbours and leaves flat ground alone", () => {
    const terrain = new Terrain();
    const spike = new Float32Array(CHUNK_SAMPLE_COUNT);
    spike[20 * CHUNK_SAMPLES + 20] = 16;
    terrain.addChunk(new ChunkCoord(0, 0), { heights: spike });
    stampAndWrite(terrain, disc({ x: 20, z: 20 }, { radius: 2 }), new SmoothRelief());

    assert.equal(terrain.sampleAt(20, 20), 4);
    assert.equal(terrain.sampleAt(21, 20), 1);
    assert.deepEqual(
      stampAndWrite(flatTerrain([0, 0, 3]), disc({ x: 20, z: 20 }, { radius: 8 }), new SmoothRelief()),
      []
    );
  });

  test("smooth reads the neighbour chunk across the edge, from heights before the stamp", () => {
    const terrain = flatTerrain([0, 0, 0], [1, 0, 16]);
    stampAndWrite(
      terrain,
      disc({ x: CHUNK_SAMPLES - 0.5, z: 10 }, { radius: 1 }),
      new SmoothRelief()
    );

    assert.equal(terrain.sampleAt(CHUNK_SAMPLES - 1, 10), 2);
    assert.equal(terrain.sampleAt(CHUNK_SAMPLES, 10), 14);
  });

  test("a ramp slopes the ground between its ends, along its width and no further", () => {
    const terrain = flatTerrain([0, 0, 0]);
    const ramp = new Ramp(
      { x: 10, z: 20, height: 0 },
      { x: 30, z: 20, height: 10 },
      new BrushShape({ radius: 3, strength: 1, falloff: "constant" })
    );
    for (const { tile, heights } of new HeightStamp(ramp, ramp).patches(terrain)) {
      terrain.writeTile(tile, heights);
    }

    assert.deepEqual([10, 20, 30].map((x) => terrain.sampleAt(x, 20)), [0, 5, 10]);
    assert.deepEqual([23, 24].map((z) => terrain.sampleAt(20, z)), [5, 0]);
    assert.deepEqual([33, 34].map((x) => terrain.sampleAt(x, 20)), [10, 0]);
  });
});
