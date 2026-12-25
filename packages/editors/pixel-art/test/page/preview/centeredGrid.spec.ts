// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { centeredGridPositions } from "../../../page/src/preview/centeredGrid.ts";

describe("centeredGridPositions", () => {
  test("centers previews in a near-square layout", () => {
    for (const [count, positions] of [
      [0, []],
      [1, [[0, 0, 0]]],
      [3, [[-1, 1, 0], [1, 1, 0], [-1, -1, 0]]]
    ] as const) {
      assert.deepEqual(
        centeredGridPositions(count, 2).map(({ x, y, z }) => [x, y, z]),
        positions
      );
    }
  });
});
