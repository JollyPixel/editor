// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SnapshotSheet } from "../../src/golem/SnapshotSheet.ts";

describe("SnapshotSheet", () => {
  test("lays up to three views in a row, more in a near-square grid", () => {
    const layouts = [1, 2, 3, 4, 5, 7].map((count) => {
      const sheet = new SnapshotSheet(count, 1024);

      return [count, sheet.columns, sheet.rows, sheet.cell, sheet.width, sheet.height];
    });

    assert.deepEqual(layouts, [
      [1, 1, 1, 1024, 1024, 1024],
      [2, 2, 1, 512, 1024, 512],
      [3, 3, 1, 341, 1023, 341],
      [4, 2, 2, 512, 1024, 1024],
      [5, 3, 2, 341, 1023, 682],
      [7, 3, 3, 341, 1023, 1023]
    ]);
  });

  test("places cells row by row", () => {
    const sheet = new SnapshotSheet(5, 900);

    assert.deepEqual([0, 2, 3, 4].map((index) => sheet.cellAt(index)), [
      { x: 0, y: 0 },
      { x: 600, y: 0 },
      { x: 0, y: 300 },
      { x: 300, y: 300 }
    ]);
  });
});
