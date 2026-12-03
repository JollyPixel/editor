// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CoarseVoxelWorld } from "../../../../src/view/meshing/coarse/CoarseVoxelWorld.ts";
import {
  voxelBlockId,
  VOXEL_ABSENT
} from "../../../../src/document/world/storage/packedVoxel.ts";
import { makeBlockDef } from "../../../helpers/blocks.ts";
import {
  makeMeshFixture,
  place,
  type MeshFixture,
  type Vec3Tuple
} from "../../../helpers/meshFixture.ts";
import { CUBE_ID as kStoneId } from "../../../helpers/ids.ts";

// CONSTANTS
const kGrassId = 5;
const kDirtId = 6;
const kWaterId = 7;
const kCellsPerRow = 4;
const kSideFaces = kCellsPerRow * kCellsPerRow;

function makeFixture(): MeshFixture {
  return makeMeshFixture({
    blocks: [
      makeBlockDef(kGrassId, "cube"),
      makeBlockDef(kDirtId, "cube"),
      makeBlockDef(kWaterId, "cube")
    ]
  });
}

function fill(
  fixture: MeshFixture,
  [minX, minY, minZ]: Vec3Tuple,
  [maxX, maxY, maxZ]: Vec3Tuple,
  blockId = kStoneId
): void {
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        place(fixture, [x, y, z], blockId);
      }
    }
  }
}

function coarseBlockAt(
  fixture: MeshFixture,
  [x, y, z]: Vec3Tuple,
  level = 1
): number | null {
  const [layer] = new CoarseVoxelWorld(fixture.world, level).layers();
  const packed = layer.chunkAt(0, 0, 0)?.storedAt(x, y, z) ?? VOXEL_ABSENT;

  return packed === VOXEL_ABSENT ? null : voxelBlockId(packed);
}

describe("CoarseVoxelWorld - cell sampling", () => {
  it("fills a cell more than half of whose voxels are filled", () => {
    const fixture = makeFixture();
    fill(fixture, [0, 0, 0], [1, 0, 1]);
    place(fixture, [0, 1, 0]);

    assert.equal(coarseBlockAt(fixture, [0, 0, 0]), kStoneId);
  });

  it("leaves a half-filled cell resting on filled cells empty", () => {
    const fixture = makeFixture();
    fill(fixture, [0, 0, 0], [1, 2, 1]);

    assert.equal(coarseBlockAt(fixture, [0, 1, 0]), null);
  });

  for (const level of [1, 2]) {
    it(`lowers a sheet floating over air into the cell below at level ${level}`, () => {
      const fixture = makeFixture();
      fill(fixture, [0, 0, 0], [3, 0, 3]);
      fill(fixture, [0, 4, 0], [3, 4, 3], kWaterId);

      assert.equal(coarseBlockAt(fixture, [0, (4 >> level) - 1, 0], level), kWaterId);
      assert.equal(coarseBlockAt(fixture, [0, 4 >> level, 0], level), null);
    });
  }

  it("keeps a sheet that reaches the top of its cell in that cell", () => {
    const fixture = makeFixture();
    fill(fixture, [0, 5, 0], [1, 5, 1], kWaterId);

    assert.equal(coarseBlockAt(fixture, [0, 2, 0]), kWaterId);
    assert.equal(coarseBlockAt(fixture, [0, 1, 0]), null);
  });

  it("lowers a sheet resting on the ground onto the ground's top cell", () => {
    const fixture = makeFixture();
    fill(fixture, [0, 0, 0], [1, 1, 1], kDirtId);
    fill(fixture, [0, 2, 0], [1, 2, 1], kWaterId);

    assert.equal(coarseBlockAt(fixture, [0, 0, 0]), kWaterId);
    assert.equal(coarseBlockAt(fixture, [0, 1, 0]), null);
  });

  it("drops a sheet floating over air that leaves part of the cell uncovered", () => {
    const fixture = makeFixture();
    fill(fixture, [0, 4, 0], [1, 4, 0], kWaterId);
    place(fixture, [0, 4, 1], kWaterId);

    assert.equal(coarseBlockAt(fixture, [0, 2, 0]), null);
  });

  it("keeps a thin column that stands on the cell below", () => {
    const fixture = makeFixture();
    fill(fixture, [0, 0, 0], [1, 1, 1]);
    fill(fixture, [0, 2, 0], [0, 3, 0], kDirtId);

    assert.equal(coarseBlockAt(fixture, [0, 1, 0]), kDirtId);
  });

  it("drops a thin column floating over empty cells", () => {
    const fixture = makeFixture();
    fill(fixture, [0, 2, 0], [0, 3, 0], kDirtId);

    assert.equal(coarseBlockAt(fixture, [0, 1, 0]), null);
  });

  it("takes its block from the majority of the highest filled layer", () => {
    const fixture = makeFixture();
    fill(fixture, [0, 0, 0], [1, 0, 1], kDirtId);
    fill(fixture, [0, 1, 0], [1, 1, 1], kGrassId);
    place(fixture, [1, 1, 1], kStoneId);

    assert.equal(coarseBlockAt(fixture, [0, 0, 0]), kGrassId);
  });

  it("samples the same cells one at a time as for a whole chunk", () => {
    const fixture = makeFixture();
    for (let x = 0; x < 8; x++) {
      for (let z = 0; z < 8; z++) {
        const height = ((x * 7) + (z * 3)) % 8;
        fill(fixture, [x, 0, z], [x, height, z], (x + z) % 2 === 0 ? kGrassId : kDirtId);
      }
    }
    fill(fixture, [0, 8, 0], [3, 8, 3], kWaterId);

    const [lazy] = new CoarseVoxelWorld(fixture.world, 1).layers();
    const [whole] = new CoarseVoxelWorld(fixture.world, 1).layers();
    const lazyChunk = lazy.chunkAt(0, 0, 0);
    const wholeChunk = whole.chunkAt(0, 0, 0);
    assert.ok(lazyChunk && wholeChunk);
    assert.ok(wholeChunk.voxelCount > 0);
    assert.equal(voxelBlockId(wholeChunk.store.get(3 << 2)), kWaterId);
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 4; y++) {
        for (let z = 0; z < 4; z++) {
          assert.equal(
            lazyChunk.storedAt(x, y, z),
            wholeChunk.store.get(x | (y << 2) | (z << 4)),
            `cell ${x},${y},${z}`
          );
        }
      }
    }
  });

  it("has no chunk over a region without source chunks", () => {
    const fixture = makeFixture();
    place(fixture, [0, 0, 0]);
    const [layer] = new CoarseVoxelWorld(fixture.world, 1).layers();

    assert.equal(layer.chunkAt(4, 0, 0), undefined);
  });
});

describe("CoarseVoxelWorld - skirts", () => {
  it("keeps the two top rows of a side the neighbouring node hides", () => {
    const fixture = makeFixture();
    fill(fixture, [0, 0, 0], [15, 7, 7]);
    const world = new CoarseVoxelWorld(fixture.world, 1);
    const builder = fixture.builder.coarsen(world);
    const [geometry] = builder.buildChunkGeometries(world.membersAt(0, 0, 0)).values();

    assert.equal(geometry.faceCount, (5 * kSideFaces) + (2 * kCellsPerRow));
  });
});
