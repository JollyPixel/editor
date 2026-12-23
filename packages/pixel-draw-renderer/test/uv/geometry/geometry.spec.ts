// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  boundingRect,
  copyGeometry,
  geometryAt,
  pointInGeometry,
  rotateCorner,
  rotateGeometry,
  rotateUv,
  triangleCorner,
  visitCoveredPixels
} from "#src/uv/geometry/geometry.ts";
import type {
  UVGeometry,
  UVTriangleCorner
} from "#src/uv/geometry/types.ts";

// CONSTANTS
const kCorners: UVTriangleCorner[] = ["top-left", "top-right", "bottom-right", "bottom-left"];
const kCompound: UVGeometry = {
  shape: "compound",
  rect: { x: 0, y: 0, width: 16, height: 8 },
  parts: [
    { x: 0, y: 0, width: 0.5, height: 1 },
    {
      shape: "triangle",
      corner: "bottom-right",
      rect: { x: 0.5, y: 0, width: 0.5, height: 1 }
    }
  ]
};

function triangle(
  corner: UVTriangleCorner,
  size = 8
): UVGeometry {
  return {
    shape: "triangle",
    corner,
    rect: { x: 0, y: 0, width: size, height: size }
  };
}

describe("UV geometry coverage", () => {
  test("pointInGeometry contains only the covered area", () => {
    const cases: [string, UVGeometry, [number, number], boolean][] = [
      ["outside a triangle", triangle("bottom-right"), [100, 100], false],
      ["compound rectangle", kCompound, [1, 1], true],
      ["compound triangle", kCompound, [15, 7], true],
      ["open half of a compound triangle", kCompound, [9, 1], false],
      ["outside a compound", kCompound, [40, 2], false]
    ];
    for (const [name, geometry, [x, y], expected] of cases) {
      assert.equal(pointInGeometry({ x, y }, geometry), expected, name);
    }
    const points = [[1, 1], [7, 1], [7, 7], [1, 7]];
    for (const [index, corner] of kCorners.entries()) {
      assert.deepEqual(
        points.map(([x, y]) => pointInGeometry({ x, y }, triangle(corner))),
        points.map((_, point) => point !== (index + 2) % 4),
        corner
      );
    }
  });

  test("visitCoveredPixels visits covered pixels in row order until the visitor stops", () => {
    const size = { x: 8, y: 8 };
    const cases: [string, UVGeometry, number[]][] = [
      ["rect", { x: 1, y: 2, width: 3, height: 2 }, [17, 18, 19, 25, 26, 27]],
      ["triangle", triangle("top-left", 4), [0, 1, 2, 3, 8, 9, 10, 16, 17, 24]],
      ["clipped past the end", { x: 6, y: 6, width: 4, height: 4 }, [54, 55, 62, 63]],
      ["clipped before the start", { x: -2, y: -3, width: 3, height: 4 }, [0]]
    ];
    for (const [name, geometry, expected] of cases) {
      const visited: number[] = [];
      assert.equal(visitCoveredPixels(geometry, size, (index) => visited.push(index) > 0), true, name);
      assert.deepEqual(visited, expected, name);
    }

    const visited: number[] = [];
    assert.equal(visitCoveredPixels(cases[0][1], size, (index) => visited.push(index) < 3), false);
    assert.deepEqual(visited, [17, 18, 19]);
  });
});

describe("UV geometry rotation", () => {
  test("a rect keeps its top-left corner and swaps its size, turns wrapping", () => {
    const rect = { x: 2, y: 3, width: 16, height: 8 };
    const turned = { ...rect, width: 8, height: 16 };
    assert.deepEqual(rotateGeometry(rect, 1), { ...turned, rotation: 1 });
    assert.deepEqual(rotateGeometry(rect, 2), { ...rect, rotation: 2 });
    assert.deepEqual(rotateGeometry(rect, -1), { ...turned, rotation: 3 });
    assert.deepEqual(rotateGeometry(rect, 4), rect);
  });

  test("compound parts turn inside the unit square", () => {
    assert.deepEqual(rotateGeometry(kCompound, 1), {
      shape: "compound",
      rect: { x: 0, y: 0, width: 8, height: 16 },
      parts: [
        { x: 0, y: 0, width: 1, height: 0.5 },
        {
          shape: "triangle",
          corner: "bottom-left",
          rect: { x: 0, y: 0.5, width: 1, height: 0.5 }
        }
      ],
      rotation: 1
    });
  });

  test("corners turn clockwise, and four turns restore every geometry", () => {
    for (const [index, corner] of kCorners.entries()) {
      assert.equal(rotateCorner(corner, 1), kCorners[(index + 1) % 4], corner);
      assert.equal(rotateCorner(corner, -1), kCorners[(index + 3) % 4], corner);
      assert.equal(triangleCorner(rotateGeometry(triangle(corner), 1)), kCorners[(index + 1) % 4], corner);
    }
    for (const geometry of [{ x: 1, y: 2, width: 16, height: 8 }, triangle("bottom-right"), kCompound]) {
      let turned: UVGeometry = geometry;
      for (let turn = 0; turn < 4; turn++) {
        turned = rotateGeometry(turned, 1);
      }
      assert.deepEqual(turned, geometry);
    }
  });

  test("rotateUv sends the face top edge to the rect right edge on a clockwise turn", () => {
    const turns = [[0.25, 1], [1, 0.75], [0.75, 0], [0, 0.25]];
    for (const [turn, expected] of turns.entries()) {
      assert.deepEqual(rotateUv(0.25, 1, turn), expected, `${turn}`);
      assert.deepEqual(rotateUv(0.25, 1, turn - 4), expected, `${turn - 4}`);
    }
  });

  test("copies and moves keep the orientation, boundingRect drops it", () => {
    const rect = { x: 0, y: 0, width: 4, height: 8 };
    const geometry: UVGeometry = { ...rect, rotation: 3, mirrored: true };
    const moved = { ...rect, x: 5, y: 6 };

    assert.deepEqual(copyGeometry(geometry), geometry);
    assert.deepEqual(copyGeometry(kCompound), kCompound);
    assert.notEqual(copyGeometry(kCompound), kCompound);
    assert.deepEqual(geometryAt(geometry, moved), { ...moved, rotation: 3, mirrored: true });
    assert.deepEqual(boundingRect(geometry), rect);
    assert.deepEqual(geometryAt(triangle("top-left"), moved), { ...triangle("top-left"), rect: moved });
  });
});
