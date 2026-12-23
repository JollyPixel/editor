// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { groupPositionsByColor } from "#src/buffer/colorGroups.ts";
import { BLUE, RED } from "../helpers/colors.ts";

test("groupPositionsByColor groups the positions sharing a color", () => {
  const [first, second, third] = [0, 1, 2].map((x) => {
    return { x, y: 0 };
  });

  assert.deepEqual(
    groupPositionsByColor([first, second, third], [RED, BLUE, { ...RED }]),
    [
      { color: RED, positions: [first, third] },
      { color: BLUE, positions: [second] }
    ]
  );
});

test("groupPositionsByColor doesn't collide colors outside the byte range", () => {
  const groups = groupPositionsByColor(
    [{ x: 0, y: 0 }, { x: 1, y: 0 }],
    [
      { r: 0, g: 256, b: 0, a: 255 },
      { r: 1, g: 0, b: 0, a: 255 }
    ]
  );

  assert.equal(groups.length, 2);
});
