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

function box(
  min: [number, number, number],
  max: [number, number, number]
): THREE.Box3 {
  return new THREE.Box3(
    new THREE.Vector3(...min),
    new THREE.Vector3(...max)
  );
}

describe("fitModelGrid", () => {
  test("scales the cells and extent with each model footprint", () => {
    const grid = createModelGrid();

    fitModelGrid(grid, box([-0.5, 0, -0.5], [0.5, 1, 0.5]));
    assert.deepEqual([grid.cellSize, grid.extent, grid.fadeDistance], [0.1, 3, 3]);

    fitModelGrid(grid, box([-60, 0, -20], [40, 180, 20]));
    assert.deepEqual([grid.cellSize, grid.extent, grid.fadeDistance], [10, 400, 400]);
  });

  test("sits under a model that reaches below the ground", () => {
    const grid = createModelGrid();
    fitModelGrid(grid, box([-1, -2, -1], [1, 2, 1]));

    assert.equal(grid.offset, -2);
  });
});
