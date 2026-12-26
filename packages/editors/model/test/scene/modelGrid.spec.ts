// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  createModelGrid,
  fitModelGrid
} from "#src/scene/modelGrid.ts";

describe("fitModelGrid", () => {
  test("scales with the model's footprint and sits under what reaches below the ground", () => {
    const grid = createModelGrid();

    for (const [min, max, cellSize, extent, offset] of [
      [[-0.5, 0, -0.5], [0.5, 1, 0.5], 0.1, 3, 0],
      [[-60, 5, -20], [40, 180, 20], 10, 400, 0],
      [[-1, -2, -1], [1, 2, 1], 0.1, 6, -2],
      [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity], 0.1, 6, 0]
    ] as const) {
      fitModelGrid(grid, new THREE.Box3(
        new THREE.Vector3(...min),
        new THREE.Vector3(...max)
      ));
      assert.deepEqual(
        [grid.cellSize, grid.extent, grid.fadeDistance, grid.offset],
        [cellSize, extent, extent, offset],
        `from ${min} to ${max}`
      );
    }
  });
});
