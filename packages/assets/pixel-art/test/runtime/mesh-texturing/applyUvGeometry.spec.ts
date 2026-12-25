// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type { UVGeometry } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { applyUvGeometry } from "#src/runtime/mesh-texturing/applyUvGeometry.ts";
import type { FaceVertexRange } from "#src/runtime/mesh-texturing/types.ts";
import {
  FACE_UVS,
  NO_EDGE,
  readEdge,
  readRegion,
  readUvs,
  uvGeometry
} from "../../helpers/runtime/geometry.ts";

// CONSTANTS
const kTriangleUvs = [0, 0, 1, 0, 1, 1];
const kWhole = { x: 0, y: 0, width: 64, height: 64 };
const kSquare = { x: 0, y: 0, width: 16, height: 16 };
const kRect = { x: 16, y: 8, width: 16, height: 8 };
const kRectBounds = [16.5, 48.5, 31.5, 55.5];

function applied(
  baseUv: number[],
  geometry: UVGeometry,
  ranges: FaceVertexRange[] = [{ start: 0, count: baseUv.length / 2 }]
): THREE.BufferGeometry {
  const target = uvGeometry(baseUv);
  applyUvGeometry(target, Float32Array.from(baseUv), geometry, { x: 64, y: 64 }, ranges);

  return target;
}

describe("applyUvGeometry", () => {
  const cases: [string, number[], UVGeometry, number[]][] = [
    [
      "scales fractional base UVs into a rect, not to its corners",
      [0, 0, 1, 0, 1, 0.5, 0, 0.5],
      kSquare,
      [0, 0.75, 0.25, 0.75, 0.25, 0.875, 0, 0.875]
    ],
    [
      "projects a triangle into its rect",
      kTriangleUvs,
      { shape: "triangle", corner: "bottom-right", rect: { x: 16, y: 32, width: 16, height: 16 } },
      [0.25, 0.25, 0.5, 0.25, 0.5, 0.5]
    ],
    [
      "orients a bottom-left triangle",
      kTriangleUvs,
      { shape: "triangle", corner: "bottom-left", rect: kWhole },
      [1, 0, 0, 0, 0, 1]
    ],
    [
      "orients a top-right triangle",
      kTriangleUvs,
      { shape: "triangle", corner: "top-right", rect: kWhole },
      [0, 1, 1, 1, 1, 0]
    ],
    [
      "orients a top-left triangle",
      kTriangleUvs,
      { shape: "triangle", corner: "top-left", rect: kWhole },
      [1, 1, 0, 1, 0, 0]
    ],
    [
      "orients a rotated triangle from its original corner",
      kTriangleUvs,
      { shape: "triangle", corner: "bottom-left", rect: kWhole, rotation: 1 },
      [0, 1, 0, 0, 1, 0]
    ],
    [
      "places a compound by its bounds, like a rect",
      FACE_UVS,
      { shape: "compound", rect: kSquare, parts: [{ x: 0, y: 0.5, width: 1, height: 0.5 }] },
      [0, 1, 0.25, 1, 0, 0.75, 0.25, 0.75]
    ],
    [
      "sends the top edge to the right edge on a clockwise turn",
      FACE_UVS,
      { ...kSquare, rotation: 1 },
      [0.25, 1, 0.25, 0.75, 0, 1, 0, 0.75]
    ],
    [
      "mirrors across the vertical axis before the turn",
      FACE_UVS,
      { ...kSquare, rotation: 1, mirrored: true },
      [0.25, 0.75, 0.25, 1, 0, 0.75, 0, 1]
    ]
  ];
  for (const [name, baseUv, geometry, expected] of cases) {
    test(name, () => {
      assert.deepEqual(readUvs(applied(baseUv, geometry)), expected);
    });
  }

  test("writes every range and leaves the other vertices as they were, unclamped", () => {
    const geometry = applied([0, 0, 1, 1, 0.5, 0.5, 1, 0], kRect, [
      { start: 0, count: 1 },
      { start: 3, count: 1 }
    ]);

    assert.deepEqual(readUvs(geometry), [0.25, 0.75, 1, 1, 0.5, 0.5, 0.5, 0.75]);
    assert.deepEqual([0, 3].map((index) => readRegion(geometry, index)), [kRectBounds, kRectBounds]);
    const [minX, minY, maxX, maxY] = readRegion(geometry, 1);
    assert.ok(Math.max(minX, minY) < -1000 && Math.min(maxX, maxY) > 1000);
    assert.deepEqual(readEdge(geometry, 1), NO_EDGE);
    for (const name of ["uv", "uvRegion", "uvEdge"]) {
      const attribute = geometry.getAttribute(name);
      assert.ok(attribute instanceof THREE.BufferAttribute && attribute.version > 0, name);
    }
  });

  test("clamps a rotated rect and a compound to their bounding rect only", () => {
    for (const shape of [
      { ...kRect, rotation: 1 as const },
      { shape: "compound" as const, rect: kRect, parts: [{ x: 0, y: 0, width: 1, height: 0.5 }] }
    ]) {
      const geometry = applied(FACE_UVS, shape);
      assert.deepEqual(readRegion(geometry, 0), kRectBounds);
      assert.deepEqual(readEdge(geometry, 0), NO_EDGE);
    }
  });

  test("keeps the diagonal of a rotated triangle in texture space, around its vertices", () => {
    const triangle = { shape: "triangle", rect: kRect, corner: "top-right" } as const;
    const expected = readEdge(applied(kTriangleUvs, triangle), 0);

    for (const rotation of [0, 1, 2, 3] as const) {
      const geometry = applied(kTriangleUvs, { ...triangle, rotation });
      const [nx, ny, offset] = readEdge(geometry, 0);
      assert.deepEqual([nx, ny, offset], expected);
      const uvs = readUvs(geometry);
      for (let index = 0; index < uvs.length; index += 2) {
        const distance = (nx * uvs[index] * 64) + (ny * uvs[index + 1] * 64) - offset;
        assert.ok(distance < 0.1, `rotation ${rotation}: a vertex is ${distance} texels out`);
      }
    }
  });
});
