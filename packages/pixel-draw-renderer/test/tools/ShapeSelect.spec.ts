// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ShapeSelect } from "#src/tools/ShapeSelect.ts";
import { drawnBuffer } from "../helpers/pixels.ts";

describe("ShapeSelect", () => {
  test("selects the seed's shape in its bounding box, enclosed holes included", () => {
    const cases: Record<string, [string[], string[]]> = {
      "filled rectangle": [["....", ".##.", ".##.", ".##."], ["##", "##", "##"]],
      "hollow ring": [
        ["#####", "#ooo#", "#o.o#", "#ooo#", "#####"],
        ["#####", "#####", "#####", "#####", "#####"]
      ],
      "concave corner": [["...", ".#.", ".##"], ["#.", "##"]],
      "arch open at the bottom": [["###", "#.#", "#.#"], ["###", "#.#", "#.#"]],
      "arch open at the top": [["#.#", "#.#", "###"], ["#.#", "#.#", "###"]],
      "arch open at the left": [["###", "..#", "###"], ["###", "..#", "###"]],
      "arch open at the right": [["###", "#..", "###"], ["###", "#..", "###"]]
    };
    for (const [name, [rows, mask]] of Object.entries(cases)) {
      const y = rows.findIndex((row) => row.includes("#"));
      const x = rows[y].indexOf("#");
      const left = Math.min(...rows.filter((row) => row.includes("#")).map((row) => row.indexOf("#")));

      assert.deepEqual(ShapeSelect.compute(drawnBuffer(rows), { x, y }), {
        rect: { x: left, y, width: mask[0].length, height: mask.length },
        mask: [...mask.join("")].map((cell) => cell === "#")
      }, name);
    }
  });

  test("selects nothing for an isolated pixel or a seed out of bounds", () => {
    const buffer = drawnBuffer(["...", ".#.", "..."]);
    assert.equal(ShapeSelect.compute(buffer, { x: 1, y: 1 }), null);
    assert.equal(ShapeSelect.compute(buffer, { x: -1, y: 0 }), null);
  });
});
