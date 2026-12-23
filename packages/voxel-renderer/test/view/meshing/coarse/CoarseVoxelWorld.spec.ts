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
import { CUBE_ID as kStone } from "../../../helpers/ids.ts";
import {
  makeMeshFixture,
  place,
  type MeshFixture,
  type Vec3Tuple
} from "../../../helpers/meshFixture.ts";

// CONSTANTS
const kGrass = 5;
const kDirt = 6;
const kWater = 7;
const kCellsPerRow = 4;

type Fill = [min: Vec3Tuple, max: Vec3Tuple, blockId?: number];

function makeFixture(
  ...fills: Fill[]
): MeshFixture {
  const fixture = makeMeshFixture({
    blocks: [kGrass, kDirt, kWater].map((id) => makeBlockDef(id, "cube"))
  });
  for (const [min, max, blockId = kStone] of fills) {
    for (let x = min[0]; x <= max[0]; x++) {
      for (let y = min[1]; y <= max[1]; y++) {
        for (let z = min[2]; z <= max[2]; z++) {
          place(fixture, [x, y, z], blockId);
        }
      }
    }
  }

  return fixture;
}

function coarseColumn(
  fixture: MeshFixture,
  level: number
): (number | null)[] {
  const [layer] = new CoarseVoxelWorld(fixture.world, level).layers();
  const chunk = layer.chunkAt(0, 0, 0);
  const column = [0, 1, 2, 3].map((y) => {
    const packed = chunk?.storedAt(0, y, 0) ?? VOXEL_ABSENT;

    return packed === VOXEL_ABSENT ? null : voxelBlockId(packed);
  });

  return column.slice(0, column.findLastIndex((blockId) => blockId !== null) + 1);
}

describe("CoarseVoxelWorld", () => {
  it("rejects a level that is not a positive integer", () => {
    for (const level of [0, 1.5]) {
      assert.throws(
        () => new CoarseVoxelWorld(makeFixture().world, level),
        /level must be a positive integer/
      );
    }
  });

  it("fills a cell from most of its voxels, or from what stands out in it", () => {
    const cases: [name: string, fills: Fill[], column: (number | null)[], level?: number][] = [
      ["over half filled", [[[0, 0, 0], [1, 0, 1]], [[0, 1, 0], [0, 1, 0]]], [kStone]],
      ["half filled on filled cells", [[[0, 0, 0], [1, 2, 1]]], [kStone]],
      ["a sheet over air", [[[0, 0, 0], [3, 0, 3]], [[0, 4, 0], [3, 4, 3], kWater]], [null, kWater]],
      ["at level 2", [[[0, 0, 0], [3, 0, 3]], [[0, 4, 0], [3, 4, 3], kWater]], [kWater], 2],
      ["a sheet at the top of its cell", [[[0, 5, 0], [1, 5, 1], kWater]], [null, null, kWater]],
      ["a sheet on the ground", [[[0, 0, 0], [1, 1, 1], kDirt], [[0, 2, 0], [1, 2, 1], kWater]], [kWater]],
      ["a sheet with a hole", [[[0, 4, 0], [1, 4, 0], kWater], [[0, 4, 1], [0, 4, 1], kWater]], []],
      ["a standing column", [[[0, 0, 0], [1, 1, 1]], [[0, 2, 0], [0, 3, 0], kDirt]], [kStone, kDirt]],
      ["a floating column", [[[0, 2, 0], [0, 3, 0], kDirt]], []],
      ["the majority of the top", [
        [[0, 0, 0], [1, 0, 1], kDirt],
        [[0, 1, 0], [1, 1, 1], kGrass],
        [[1, 1, 1], [1, 1, 1], kStone]
      ], [kGrass]]
    ];
    for (const [name, fills, column, level = 1] of cases) {
      assert.deepEqual(coarseColumn(makeFixture(...fills), level), column, name);
    }
  });

  it("samples the same cells one at a time as for a whole chunk", () => {
    const fixture = makeFixture(
      ...Array.from({ length: 64 }, (_, index): Fill => {
        const [x, z] = [index % 8, index >> 3];

        return [[x, 0, z], [x, ((x * 7) + (z * 3)) % 8, z], (x + z) % 2 === 0 ? kGrass : kDirt];
      }),
      [[0, 8, 0], [3, 8, 3], kWater]
    );
    const [lazy, whole] = [1, 1].map((level) => {
      const [layer] = new CoarseVoxelWorld(fixture.world, level).layers();
      const chunk = layer.chunkAt(0, 0, 0);
      assert.ok(chunk);

      return chunk;
    });
    assert.ok(whole.voxelCount > 0);
    assert.equal(voxelBlockId(whole.store.get(3 << 2)), kWater);
    for (let cell = 0; cell < 64; cell++) {
      const [x, y, z] = [cell & 3, (cell >> 2) & 3, cell >> 4];
      assert.equal(lazy.storedAt(x, y, z), whole.store.get(cell), `cell ${x},${y},${z}`);
    }
  });

  it("samples a chunk again only after a reset, and none without a source", () => {
    const fixture = makeFixture([[0, 0, 0], [1, 1, 1]]);
    const world = new CoarseVoxelWorld(fixture.world, 1);
    const [layer] = world.layers();
    const chunk = layer.chunkAt(0, 0, 0);
    assert.ok(chunk);
    assert.equal(layer.chunkAt(0, 0, 0), chunk);
    assert.equal(world.layers()[0], layer);
    world.reset();
    assert.notEqual(layer.chunkAt(0, 0, 0), chunk);
    assert.equal(layer.chunkAt(4, 0, 0), undefined);
    assert.deepEqual(world.membersAt(4, 0, 0), []);
    assert.deepEqual(world.membersAt(0, 0, 0, { isVisible: () => false }), []);
  });

  it("keeps the two top rows of a side the neighbouring node hides", () => {
    const fixture = makeFixture([[0, 0, 0], [15, 7, 7]]);
    const world = new CoarseVoxelWorld(fixture.world, 1);
    const [geometry] = fixture.builder
      .coarsen(world)
      .buildChunkGeometries(world.membersAt(0, 0, 0))
      .values();
    assert.equal(geometry.faceCount, (5 * kCellsPerRow * kCellsPerRow) + (2 * kCellsPerRow));
  });
});
