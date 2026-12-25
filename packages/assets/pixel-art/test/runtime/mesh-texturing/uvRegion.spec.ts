// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { UVTriangleCorner } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import {
  diagonalHalfPlane,
  texelBounds
} from "#src/runtime/mesh-texturing/uvRegion.ts";

// CONSTANTS
const kTextureSize = { x: 64, y: 64 };
const kRect = { x: 16, y: 8, width: 16, height: 8 };

function edgeDistance(
  corner: UVTriangleCorner,
  [localX, localY]: [number, number]
): number {
  const [nx, ny, offset] = diagonalHalfPlane(kRect, corner, kTextureSize);
  const x = kRect.x + (localX * kRect.width);
  const y = kTextureSize.y - (kRect.y + (localY * kRect.height));

  return (nx * x) + (ny * y) - offset;
}

test("texelBounds collapses a sub-texel rect onto its first texel centre", () => {
  assert.deepEqual(
    texelBounds({ x: 4, y: 4, width: 0.5, height: 0.5 }, kTextureSize),
    [4.5, 60, 4.5, 60]
  );
});

describe("diagonalHalfPlane", () => {
  test("keeps the half of the corner inside, past an inset of a fraction of a texel", () => {
    const cases: [UVTriangleCorner, inside: [number, number], outside: [number, number]][] = [
      ["top-left", [0.2, 0.2], [0.8, 0.8]],
      ["top-right", [0.8, 0.2], [0.2, 0.8]],
      ["bottom-left", [0.2, 0.8], [0.8, 0.2]],
      ["bottom-right", [0.8, 0.8], [0.2, 0.2]]
    ];
    for (const [corner, inside, outside] of cases) {
      assert.ok(edgeDistance(corner, inside) < 0, corner);
      assert.ok(edgeDistance(corner, outside) > 0, corner);
      const onDiagonal = edgeDistance(corner, [0.5, 0.5]);
      assert.ok(onDiagonal > 0 && onDiagonal < 0.5, corner);
    }
  });
});
