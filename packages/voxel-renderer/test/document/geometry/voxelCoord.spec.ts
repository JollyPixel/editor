// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { floorVoxelPosition, resolveSurfaceCell } from "../../../src/document/geometry/index.ts";

type Coord = [number, number, number];

function toCoord(
  [x, y, z]: Coord
) {
  return Object.freeze({ x, y, z });
}

describe("floorVoxelPosition", () => {
  it("takes the cell a point falls inside, away from zero on negative coordinates", () => {
    const cases: [point: Coord, cell: Coord][] = [
      [[3, 1, 4], [3, 1, 4]],
      [[3.2, 1.9, 4.7], [3, 1, 4]],
      [[-0.2, -1.5, -33], [-1, -2, -33]]
    ];
    for (const [point, cell] of cases) {
      assert.deepEqual(floorVoxelPosition(toCoord(point)), toCoord(cell), String(point));
    }
  });
});

describe("resolveSurfaceCell", () => {
  it("takes the free cell in front of the surface and the solid one behind it", () => {
    const slope: Coord = [0, Math.SQRT1_2, -Math.SQRT1_2];
    const cases: [name: string, point: Coord, normal: Coord, front: Coord, back: Coord][] = [
      ["top", [3.2, 1, 4.7], [0, 1, 0], [3, 1, 4], [3, 0, 4]],
      ["side", [5, 2.5, 2.5], [1, 0, 0], [5, 2, 2], [4, 2, 2]],
      ["low on a ramp", [3.5, 2.3, 4.7], slope, [3, 3, 4], [3, 2, 4]],
      ["high on a ramp", [3.5, 2.9, 4.1], slope, [3, 3, 4], [3, 2, 4]],
      ["on a ramp facing sideways", [3.5, 2.3, 4.7], [Math.SQRT1_2, Math.SQRT1_2, 0], [3, 3, 4], [3, 2, 4]],
      ["slanted, one step at most", [1.5, 1.5, 1.5], [0.6, 0.5, 0.62], [1, 1, 2], [1, 1, 1]]
    ];
    for (const [name, point, normal, front, back] of cases) {
      const hit = [toCoord(point), toCoord(normal)] as const;
      assert.deepEqual(resolveSurfaceCell(...hit), toCoord(front), `${name}, default side`);
      assert.deepEqual(resolveSurfaceCell(...hit, "front"), toCoord(front), name);
      assert.deepEqual(resolveSurfaceCell(...hit, "back"), toCoord(back), name);
    }
  });
});
