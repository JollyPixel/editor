// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CHUNK_SAMPLES, ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { CHUNK_SAMPLE_COUNT } from "#src/terrain/chunk/TerrainChunk.ts";
import { Terrain } from "#src/terrain/Terrain.ts";
import { LodRanges } from "#src/view/lod/LodRanges.ts";
import { QuadtreeSelection } from "#src/view/lod/QuadtreeSelection.ts";

function levelAt(
  terrain: Terrain,
  ranges: LodRanges,
  x: number
): number {
  const nodes = new QuadtreeSelection(terrain, ranges).select({ x: 10, y: 20, z: 30 });
  const node = nodes.find((candidate) => (
    candidate.x <= x && candidate.x + candidate.size > x && candidate.z === 0
  ));
  assert.ok(node, `a node over x=${x}`);

  return node.level;
}

describe("LodRanges", () => {
  test("each coarser level reaches the range ratio times farther than the previous one", () => {
    const wide = new LodRanges({ leafRange: 100, rangeRatio: 3 });
    const doubling = new LodRanges({ leafRange: 100 });

    assert.deepEqual([0, 1, 2].map((level) => wide.range(level)), [100, 300, 900]);
    assert.deepEqual([0, 1, 2].map((level) => doubling.range(level)), [100, 200, 400]);
  });

  test("a wider range ratio keeps finer levels farther from the camera", () => {
    const terrain = new Terrain();
    for (let x = 0; x < 30; x++) {
      terrain.addChunk(new ChunkCoord(x, 0));
    }

    const wide = levelAt(terrain, new LodRanges({ rangeRatio: 3 }), 900);

    assert.ok(wide < levelAt(terrain, new LodRanges(), 900));
  });

  test("a far spike gets the level of the flat ground at its distance", () => {
    const spikeX = 12 * CHUNK_SAMPLES + 9;
    const flat = new Terrain();
    const spiky = new Terrain();
    const heights = new Float32Array(CHUNK_SAMPLE_COUNT);
    heights[9 * (CHUNK_SAMPLES + 1) + 9] = 30;
    for (let x = 0; x < 20; x++) {
      flat.addChunk(new ChunkCoord(x, 0));
      spiky.addChunk(new ChunkCoord(x, 0), x === 12 ? { heights } : {});
    }
    const ranges = new LodRanges();

    assert.ok(levelAt(flat, ranges, spikeX) > 0);
    assert.equal(levelAt(spiky, ranges, spikeX), levelAt(flat, ranges, spikeX));
  });

  test("rejects a leaf range under two leaves or a range ratio outside [2, 4]", () => {
    assert.throws(() => new LodRanges({ leafRange: 40 }), RangeError);
    assert.throws(() => new LodRanges({ rangeRatio: 1.5 }), RangeError);
    assert.throws(() => new LodRanges({ rangeRatio: 5 }), RangeError);
  });
});
