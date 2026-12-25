// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import type { VoxelCoord } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { firstCellAlong } from "../../../../src/features/painting/interaction/firstCellAlong.ts";
import { cell } from "../../../helpers/voxels.ts";

function walk(
  origin: VoxelCoord,
  direction: VoxelCoord,
  matches: string[],
  distance = 10
) {
  return firstCellAlong(
    {
      origin,
      direction
    },
    distance,
    ({ x, y, z }) => matches.includes(`${x},${y},${z}`)
  );
}

describe("firstCellAlong", () => {
  test("returns the nearest matching cell the ray crosses, along any axis", () => {
    const diagonal = cell(Math.SQRT1_2, -Math.SQRT1_2, 0);

    assert.deepEqual(
      walk(cell(0.5, 5.5, 0.5), diagonal, ["4,1,0", "2,3,0"])?.cell,
      cell(2, 3, 0)
    );
    assert.deepEqual(
      walk(cell(-0.5, -0.5, -0.5), cell(-1, 0, 0), ["-4,-1,-1"])?.cell,
      cell(-4, -1, -1)
    );
  });

  test("ignores cells past the distance it may travel", () => {
    const origin = cell(0.5, 0.5, 0.5);

    assert.equal(walk(origin, cell(0, 0, 1), ["0,0,6"], 5), null);
    assert.deepEqual(walk(origin, cell(0, 0, 1), ["0,0,6"], 6)?.cell, cell(0, 0, 6));
  });

  test("reports the face the ray entered the cell through, none for its first cell", () => {
    for (const [match, entry] of [
      ["1,3,0", cell(0, 1, 0)],
      ["1,4,0", cell(-1, 0, 0)],
      ["0,5,0", null]
    ] as const) {
      assert.deepEqual(
        walk(cell(0.5, 5.5, 0.25), cell(0.6, -0.8, 0), [match])?.entry,
        entry,
        match
      );
    }
  });
});
