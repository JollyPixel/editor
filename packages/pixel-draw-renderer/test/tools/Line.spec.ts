// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Line } from "#src/tools/Line.ts";

test("Line.rasterize walks from start to end one pixel at a time", () => {
  const lines = [
    "0,0",
    "0,0 1,0 2,0 3,0",
    "0,3 0,2 0,1 0,0",
    "0,0 1,1 2,2 3,3",
    "5,5 4,6 3,7 2,8",
    "0,0 1,0 2,1 3,1 4,2 5,2"
  ];
  for (const line of lines) {
    const points = line.split(" ").map((point) => {
      const [x, y] = point.split(",").map(Number);

      return { x, y };
    });
    assert.deepEqual(Line.rasterize(points[0], points[points.length - 1]), points, line);
  }
});
