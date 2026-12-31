// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { quadDiagonal } from "#src/terrain/grid/quadDiagonal.ts";
import {
  NODE_CORNERS,
  NODE_EDGES
} from "#src/view/lod/nodeSeams.ts";
import { buildGridMesh } from "#src/view/mesh/buildGridMesh.ts";

// CONSTANTS
const kResolution = 8;

type Point = [x: number, z: number];

function sideOfDiagonal(
  [x, z]: Point,
  quadX: number,
  quadZ: number
): number {
  const [localX, localZ] = [x - quadX, z - quadZ];

  return Math.sign(quadDiagonal(quadX, quadZ) === "main" ? localX - localZ : 1 - localX - localZ);
}

describe("buildGridMesh", () => {
  test("each border vertex names its edge, and each corner its corner", () => {
    const { grid } = buildGridMesh(kResolution);

    assert.equal(grid.length, (kResolution + 1) ** 2 * 4);
    for (let vertex = 0; vertex < grid.length; vertex += 4) {
      const [x, z, edge, corner] = grid.subarray(vertex, vertex + 4);
      const where = `vertex (${x}, ${z})`;
      const edges = NODE_EDGES.flatMap(({ outward: [outX, outZ] }, slot) => (
        (outX === 0 ? z === (outZ < 0 ? 0 : kResolution) : x === (outX < 0 ? 0 : kResolution)) ? [slot] : []
      ));

      assert.ok(edges.length === 0 ? edge === -1 : edges.includes(edge), where);
      assert.equal(corner, NODE_CORNERS.findIndex(([cornerX, cornerZ]) => (
        x === cornerX * kResolution && z === cornerZ * kResolution
      )), where);
    }
  });

  test("two upward triangles split each quad along its diagonal, never across a coarse quad's", () => {
    const { grid, indices } = buildGridMesh(kResolution);
    const points = Array.from(indices, (vertex): Point => [grid[vertex * 4], grid[vertex * 4 + 1]]);

    assert.equal(points.length, kResolution ** 2 * 6);
    for (let index = 0; index < points.length; index += 3) {
      const [a, b, c] = points.slice(index, index + 3);
      const quadX = Math.min(a[0], b[0], c[0]);
      const quadZ = Math.min(a[1], b[1], c[1]);
      const fine = [a, b, c].map((point) => sideOfDiagonal(point, quadX, quadZ));
      const coarse = [a, b, c].map(([x, z]) => (
        sideOfDiagonal([x / 2, z / 2], Math.floor(quadX / 2), Math.floor(quadZ / 2))
      ));

      const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);

      assert.equal(up, 1, `quad (${quadX}, ${quadZ}) faces up`);
      assert.equal(fine.filter((side) => side === 0).length, 2, `quad (${quadX}, ${quadZ})`);
      assert.ok(!(coarse.includes(1) && coarse.includes(-1)), `coarse quad over (${quadX}, ${quadZ})`);
    }
  });

  test("rejects an odd or too small resolution", () => {
    for (const resolution of [7, 0, 2.5]) {
      assert.throws(() => buildGridMesh(resolution), RangeError, `${resolution}`);
    }
  });
});
