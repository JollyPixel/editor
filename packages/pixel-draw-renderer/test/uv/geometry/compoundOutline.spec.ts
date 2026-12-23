// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { compoundOutline } from "#src/uv/geometry/compoundOutline.ts";
import type {
  UVCompoundPart,
  UVTriangleCorner
} from "#src/uv/geometry/types.ts";

type Rect = [number, number, number, number, UVTriangleCorner?];

function readPart(
  [x, y, width, height, corner]: Rect
): UVCompoundPart {
  const rect = { x, y, width, height };

  return corner === undefined ? rect : { shape: "triangle", corner, rect };
}

function readLoops(
  parts: Rect[]
): string[] | undefined {
  return compoundOutline(parts.map(readPart))?.map((loop) => {
    const points = loop.map((point) => `${point.x},${point.y}`);
    const start = points.indexOf([...points].sort()[0]);

    return [...points.slice(start), ...points.slice(0, start)].join(" ");
  });
}

test("compoundOutline drops shared edges and traces each loop, holes counter-clockwise", () => {
  const cases: Record<string, [Rect[], string[]]> = {
    "two rectangles sharing an edge": [
      [[0, 0.5, 1, 0.5], [0.5, 0, 0.5, 0.5]],
      ["0,0.5 0.5,0.5 0.5,0 1,0 1,1 0,1"]
    ],
    "two triangles sharing a diagonal": [
      [[0, 0, 1, 1, "top-left"], [0, 0, 1, 1, "bottom-right"]],
      ["0,0 1,0 1,1 0,1"]
    ],
    "three quarters": [
      [[0, 0.5, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0, 0.5, 0.5]],
      ["0,0 1,0 1,0.5 0.5,0.5 0.5,1 0,1"]
    ],
    "a triangle on a rectangle": [
      [[0, 0.5, 1, 0.5], [0, 0, 1, 0.5, "bottom-left"]],
      ["0,0 1,0.5 1,1 0,1"]
    ],
    "a ring": [
      [[0, 0, 1, 0.25], [0, 0.75, 1, 0.25], [0, 0.25, 0.25, 0.5], [0.75, 0.25, 0.25, 0.5]],
      ["0,0 1,0 1,1 0,1", "0.25,0.25 0.25,0.75 0.75,0.75 0.75,0.25"]
    ],
    "parts touching by one corner": [
      [[0, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
      ["0,0 0.5,0 0.5,0.5 0,0.5", "0.5,0.5 1,0.5 1,1 0.5,1"]
    ],
    "overlapping parts": [
      [[0, 0, 0.75, 0.75], [0.25, 0.25, 0.75, 0.75]],
      ["0,0 0.75,0 0.75,0.75 0,0.75", "0.25,0.25 1,0.25 1,1 0.25,1"]
    ]
  };
  for (const [name, [parts, expected]] of Object.entries(cases)) {
    assert.deepEqual(readLoops(parts)?.sort(), expected, name);
  }
  assert.equal(compoundOutline([]), null);
});
