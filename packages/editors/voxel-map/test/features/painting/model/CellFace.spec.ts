// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { CellFace } from "../../../../src/features/painting/model/CellFace.ts";
import { cell } from "../../../helpers/voxels.ts";

describe("CellFace", () => {
  test("snaps a direction to its dominant axis, vertical on a tie", () => {
    for (const [direction, face] of [
      [cell(1, 0, 0), "+x"],
      [cell(-1, 0, 0), "-x"],
      [cell(0, 1, 0), "+y"],
      [cell(0, -1, 0), "-y"],
      [cell(0, 0, 1), "+z"],
      [cell(0, 0, -1), "-z"],
      [cell(0, 0.7, -0.6), "+y"],
      [cell(-0.8, 0.1, 0.5), "-x"],
      [cell(0.2, -0.3, -0.9), "-z"],
      [cell(0.5, -0.5, 0), "-y"]
    ] as const) {
      assert.equal(CellFace.fromDirection(direction).id, face, JSON.stringify(direction));
    }
  });

  test("covers its rectangle of the aimed cell, grown and lifted by the margin", () => {
    const cases = [
      [CellFace.PosY, 0, [[2, 5, -3], [3, 5, -3], [3, 5, -2], [2, 5, -2]]],
      [CellFace.NegY, 0, [[2, 4, -3], [3, 4, -3], [3, 4, -2], [2, 4, -2]]],
      [CellFace.PosX, 0, [[3, 4, -3], [3, 5, -3], [3, 5, -2], [3, 4, -2]]],
      [CellFace.NegZ, 0, [[2, 4, -3], [3, 4, -3], [3, 5, -3], [2, 5, -3]]],
      [
        CellFace.NegZ,
        0.25,
        [[1.75, 3.75, -3.25], [3.25, 3.75, -3.25], [3.25, 5.25, -3.25], [1.75, 5.25, -3.25]]
      ]
    ] as const;

    for (const [face, margin, corners] of cases) {
      assert.deepEqual(
        face.corners(cell(2, 4, -3), margin).map(({ x, y, z }) => [x, y, z]),
        corners,
        `${face.id} ${margin}`
      );
    }
  });

  test("reads a face id into its shared instance and rejects the rest", () => {
    assert.equal(CellFace.parse("-z"), CellFace.NegZ);
    assert.equal(JSON.stringify(CellFace.NegZ), "\"-z\"");
    for (const value of ["up", "+w", null, 3]) {
      assert.equal(CellFace.parse(value), undefined);
    }
  });
});
