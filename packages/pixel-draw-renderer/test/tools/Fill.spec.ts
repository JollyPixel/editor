// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Fill } from "#src/tools/Fill.ts";
import { GREEN, RED } from "../helpers/colors.ts";
import {
  byRow,
  findCells,
  drawnBuffer
} from "../helpers/pixels.ts";

describe("Fill", () => {
  test("fills only the 4-connected region of the seed's color", () => {
    const cases: Record<string, [string[], string[]]> = {
      "a rectangle inside another color": [
        ["oooooo", "o##ooo", "o##ooo", "oooooo"],
        ["......", ".##...", ".##...", "......"]
      ],
      "a diagonal neighbour": [
        ["o..", ".#.", "..#"],
        ["...", ".#.", "..."]
      ],
      "a disconnected region": [
        ["###.#", "o##.#"],
        ["###..", ".##.."]
      ],
      "a winding region": [
        ["#####", "#ooo#", "###o#"],
        ["#####", "#...#", "###.#"]
      ]
    };
    for (const [name, [rows, expected]] of Object.entries(cases)) {
      const buffer = drawnBuffer(rows);
      const seed = { x: 1, y: name === "a winding region" ? 0 : 1 };
      assert.deepEqual(byRow(Fill.floodFill(buffer, seed, GREEN)), findCells(expected), name);
      assert.deepEqual(byRow(Fill.connectedRegion(buffer, seed)), findCells(expected), name);
    }
  });

  test("tells apart colors that differ only by alpha", () => {
    const buffer = drawnBuffer(["##", "##"]);
    buffer.drawPixels([{ x: 0, y: 0 }], { ...RED, a: 0 });

    assert.equal(Fill.floodFill(buffer, { x: 1, y: 1 }, GREEN).length, 3);
  });

  test("returns nothing for a seed already in the fill color or out of bounds", () => {
    const buffer = drawnBuffer(["##", "##"]);
    assert.deepEqual(Fill.floodFill(buffer, { x: 1, y: 1 }, RED), []);
    for (const seed of [{ x: -1, y: 0 }, { x: 2, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 2 }, { x: 0.5, y: 0 }]) {
      const name = `${seed.x},${seed.y}`;
      assert.deepEqual(Fill.floodFill(buffer, seed, GREEN), [], name);
      assert.deepEqual(Fill.connectedRegion(buffer, seed), [], name);
    }
  });

  test("treats zero mask entries as walls, the seed included", () => {
    const buffer = drawnBuffer(["####"]);
    const mask = Uint8Array.from([1, 1, 0, 1]);

    assert.deepEqual(byRow(Fill.floodFill(buffer, { x: 0, y: 0 }, GREEN, mask)), findCells(["##.."]));
    assert.deepEqual(Fill.floodFill(buffer, { x: 2, y: 0 }, GREEN, mask), []);
  });
});
