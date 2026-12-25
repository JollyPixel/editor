// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import type { Vec3Like } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { PositionSource } from "../../src/shared/PositionSource.ts";
import { cell } from "../helpers/voxels.ts";

function setup(
  position: Vec3Like | null
) {
  const moves: Vec3Like[] = [];

  return {
    moves,
    source: new PositionSource({
      position: () => position,
      move: (next) => moves.push(next)
    })
  };
}

describe("PositionSource", () => {
  test("reads a rounded copy, or the origin when no layer is selected", () => {
    const position = cell(1, 2, 3);

    assert.deepEqual({ ...setup(cell(1.4, -2.6, 3)).source.read() }, cell(1, -3, 3));
    assert.deepEqual({ ...setup(null).source.read() }, cell(0, 0, 0));
    assert.notEqual(setup(position).source.read(), position);
  });

  test("moves to the rounded value only when it changes the position of a layer", () => {
    const cases: [Vec3Like | null, Vec3Like, Vec3Like[]][] = [
      [cell(0, 0, 0), cell(2.3, 0.5, -1.2), [cell(2, 1, -1)]],
      [cell(2, 0, 0), cell(2.4, 0.1, -0.2), []],
      [null, cell(1, 1, 1), []]
    ];

    for (const [position, next, expected] of cases) {
      const { source, moves } = setup(position);
      source.write(next);

      assert.deepEqual(moves.map((move) => {
        return { ...move };
      }), expected);
    }
  });
});
