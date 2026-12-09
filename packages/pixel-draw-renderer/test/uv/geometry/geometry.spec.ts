// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  pointInGeometry,
  visitCoveredPixels
} from "#src/uv/geometry/geometry.ts";
import type { UVGeometry } from "#src/uv/geometry/types.ts";
import type { Vec2 } from "#src/types.ts";

interface PointCase {
  name: string;
  point: Vec2;
  geometry: UVGeometry;
  expected: boolean;
}

test("pointInGeometry contains only a geometry's covered area", () => {
  const triangle: UVGeometry = {
    shape: "triangle",
    corner: "bottom-right",
    rect: { x: 0, y: 0, width: 8, height: 8 }
  };
  const stairSide: UVGeometry = {
    shape: "compound",
    rect: { x: 0, y: 0, width: 16, height: 16 },
    parts: [
      { x: 0, y: 0.5, width: 1, height: 0.5 },
      { x: 0.5, y: 0, width: 0.5, height: 0.5 }
    ]
  };
  const cases: PointCase[] = [
    {
      name: "triangle covered corner",
      point: { x: 7, y: 7 },
      geometry: triangle,
      expected: true
    },
    {
      name: "triangle open corner",
      point: { x: 1, y: 1 },
      geometry: triangle,
      expected: false
    },
    {
      name: "outside triangle bounds",
      point: { x: 100, y: 100 },
      geometry: triangle,
      expected: false
    },
    {
      name: "outside compound bounds",
      point: { x: 40, y: 2 },
      geometry: stairSide,
      expected: false
    }
  ];

  for (const { name, point, geometry, expected } of cases) {
    assert.strictEqual(pointInGeometry(point, geometry), expected, name);
  }
});

interface CoverageCase {
  name: string;
  geometry: UVGeometry;
  expected: number[];
}

test("visitCoveredPixels visits each covered pixel index in row order", () => {
  const size: Vec2 = { x: 8, y: 8 };
  const cases: CoverageCase[] = [
    {
      name: "rect",
      geometry: { x: 1, y: 2, width: 3, height: 2 },
      expected: [17, 18, 19, 25, 26, 27]
    },
    {
      name: "triangle",
      geometry: {
        shape: "triangle",
        corner: "top-left",
        rect: { x: 0, y: 0, width: 4, height: 4 }
      },
      expected: [0, 1, 2, 3, 8, 9, 10, 16, 17, 24]
    },
    {
      name: "rect clipped to the texture",
      geometry: { x: 6, y: 6, width: 4, height: 4 },
      expected: [54, 55, 62, 63]
    }
  ];

  for (const { name, geometry, expected } of cases) {
    const visited: number[] = [];
    const completed = visitCoveredPixels(geometry, size, (index) => {
      visited.push(index);

      return true;
    });

    assert.strictEqual(completed, true, name);
    assert.deepStrictEqual(visited, expected, name);
  }
});

test("visitCoveredPixels stops at the first pixel the visitor rejects", () => {
  const visited: number[] = [];
  const completed = visitCoveredPixels(
    { x: 0, y: 0, width: 4, height: 4 },
    { x: 4, y: 4 },
    (index) => {
      visited.push(index);

      return index !== 5;
    }
  );

  assert.strictEqual(completed, false);
  assert.deepStrictEqual(visited, [0, 1, 2, 3, 4, 5]);
});
