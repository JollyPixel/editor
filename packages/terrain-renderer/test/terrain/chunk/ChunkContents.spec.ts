// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import {
  ChunkContents,
  type ChunkBytes
} from "#src/terrain/chunk/ChunkContents.ts";
import { SPLAT_TEXEL_COUNT } from "#src/terrain/chunk/SplatMap.ts";
import { SplatTexels } from "#src/terrain/chunk/SplatTexels.ts";
import { TerrainChunk } from "#src/terrain/chunk/TerrainChunk.ts";
import { ChunkCoord } from "#src/terrain/grid/ChunkCoord.ts";
import { ChunkGrid } from "#src/terrain/grid/ChunkGrid.ts";

// CONSTANTS
const kCoord = new ChunkCoord(2, -1);

function tierContents(): ChunkContents {
  const { sampleCount, holeBytes } = ChunkGrid.at(2);

  return new ChunkContents(kCoord, {
    heights: new Float32Array(sampleCount).fill(4),
    splat: SplatTexels.uniform(SPLAT_TEXEL_COUNT, 3),
    holes: new Uint8Array(holeBytes).fill(1)
  });
}

describe("ChunkContents", () => {
  test("defaults to flat ground on the first slot without holes", () => {
    const { grid, heights, splat, holes } = new ChunkContents(kCoord);

    assert.equal(grid.tier, 1);
    assert.ok(heights.every((height) => height === 0));
    assert.equal(splat.dominantSlot(0), 0);
    assert.equal(holes, undefined);
  });

  test("reads back what it encoded", () => {
    const contents = tierContents();
    const encoded = contents.encode();

    assert.deepEqual([encoded.x, encoded.z], [2, -1]);
    assert.deepEqual(ChunkContents.decode(kCoord, encoded), contents);
    assert.deepEqual(new TerrainChunk(contents).contents(), contents);
  });

  test("leaves an empty hole mask out", () => {
    const { holeBytes } = ChunkGrid.at(1);
    const chunk = new TerrainChunk(new ChunkContents(kCoord, { holes: new Uint8Array(holeBytes) }));

    assert.equal(chunk.contents().holes, undefined);
    assert.equal("holes" in chunk.contents().encode(), false);
  });

  test("decodes missing heights as flat ground at the given tier", () => {
    const contents = ChunkContents.decode(kCoord, { tier: 4 });

    assert.equal(contents?.grid.tier, 4);
    assert.ok(contents.heights.every((height) => height === 0));
  });

  test("refuses heights, splat and holes that do not fit together", () => {
    const encoded = tierContents().encode();
    const holes = new Uint8Array(ChunkGrid.at(1).holeBytes);
    const damaged: ChunkBytes[] = [
      { ...encoded, heights: encoded.heights.slice(4) },
      { ...encoded, splat: encoded.splat.slice(1) },
      { ...encoded, holes }
    ];

    for (const bytes of damaged) {
      assert.equal(ChunkContents.decode(kCoord, bytes), null);
    }
    assert.throws(() => new ChunkContents(kCoord, { heights: new Float32Array(3) }), RangeError);
    assert.throws(() => new ChunkContents(kCoord, { splat: SplatTexels.uniform(1) }), RangeError);
    assert.throws(() => new ChunkContents(kCoord, { heights: tierContents().heights, holes }), RangeError);
  });
});
