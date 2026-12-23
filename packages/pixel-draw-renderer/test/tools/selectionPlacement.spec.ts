// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { placeSelection } from "#src/tools/selectionPlacement.ts";

test("placeSelection centres content on the cursor, else on the view, inside the texture", () => {
  const cases: [string, [number, number], [number, number] | null, [number, number]][] = [
    ["cursor", [4, 2], [8, 8], [6, 7]],
    ["view centre without a cursor", [4, 4], null, [1, 10]],
    ["overhang pulled back inside", [6, 6], [0, 15], [0, 10]],
    ["larger than the texture, pinned to the origin", [32, 20], [12, 12], [0, 0]],
    ["odd size", [3, 3], [5, 5], [4, 4]],
    ["single pixel", [1, 1], [11, 2], [11, 2]]
  ];
  for (const [name, [width, height], cursor, [x, y]] of cases) {
    assert.deepEqual(placeSelection({ width, height }, {
      cursor: cursor && { x: cursor[0], y: cursor[1] },
      viewCenter: { x: 3, y: 12 },
      bounds: { x: 16, y: 16 }
    }), { x, y, width, height }, name);
  }
});
