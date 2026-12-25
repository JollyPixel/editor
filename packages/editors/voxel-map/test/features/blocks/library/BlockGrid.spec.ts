// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import {
  BlockCell,
  BlockGrid
} from "../../../../src/features/blocks/library/BlockGrid.ts";

describe("BlockGrid", () => {
  const grid = new BlockGrid(4, 50);

  it("fits as many whole-pixel cells of 64px or more as the width allows", () => {
    for (const [width, cols, cellSize] of [
      [256, 4, 64],
      [300, 4, 75],
      [301, 4, 75],
      [40, 1, 40],
      [0, 1, 1],
      [-10, 1, 1],
      [Number.NaN, 1, 1]
    ]) {
      assert.deepEqual(BlockGrid.fit(width), new BlockGrid(cols, cellSize), `${width}`);
    }
    for (let width = 1; width <= 1000; width++) {
      const { cols, cellSize } = BlockGrid.fit(width);

      assert.ok(cols * cellSize <= width, `overflow at ${width}`);
    }
  });

  it("compares by columns and cell size", () => {
    assert.equal(grid.equals(new BlockGrid(4, 50)), true);
    assert.equal(grid.equals(new BlockGrid(4, 65)), false);
    assert.equal(grid.equals(new BlockGrid(3, 50)), false);
  });

  it("places cells row by row, shrunk by an inset that never inverts them", () => {
    for (const [cell, x, y, size] of [
      [grid.cellAt(0), 0, 0, 50],
      [grid.cellAt(3), 150, 0, 50],
      [grid.cellAt(4), 0, 50, 50],
      [grid.cellAt(9), 50, 100, 50],
      [new BlockGrid(1, 40).cellAt(2), 0, 80, 40],
      [grid.cellAt(1, 3), 53, 3, 44],
      [new BlockGrid(2, 4).cellAt(0, 10), 1.5, 1.5, 1]
    ] as const) {
      assert.deepEqual(cell, new BlockCell(x, y, size));
    }
  });

  it("finds the cell under a point, and none left of, above or right of the columns", () => {
    for (const [x, y, index] of [
      [60, 10, 1],
      [10, 60, 4],
      [-1, 10, null],
      [10, -1, null],
      [200, 10, null]
    ] as const) {
      assert.equal(grid.indexAt(x, y), index, `${x},${y}`);
    }
  });

  it("lands a pointer on the nearest cell holding a block", () => {
    for (const [x, y, count, index] of [
      [60, 10, 8, 1],
      [10, 60, 8, 4],
      [-20, 60, 8, 4],
      [500, 10, 8, 3],
      [60, -30, 8, 1],
      [10, 900, 6, 5],
      [120, 60, 6, 5],
      [120, 80, 0, 0]
    ]) {
      assert.equal(grid.landingIndex(x, y, count), index, `${x},${y} of ${count}`);
    }
  });

  it("reserves a cell to add a block, on a new row when the last one is full", () => {
    for (const [cols, count, rows] of [
      [4, 0, 1],
      [4, 3, 1],
      [4, 4, 2],
      [4, 6, 2],
      [4, 8, 3],
      [0, 2, 3]
    ]) {
      assert.equal(new BlockGrid(cols, 1).rows(count), rows, `${count} on ${cols}`);
    }
  });
});

describe("BlockCell", () => {
  const cell = new BlockCell(67, 128, 64);

  it("positions and sizes an overlay", () => {
    assert.equal(cell.style, "left:67px;top:128px;width:64px;height:64px");
  });

  it("scrolls the least needed to reveal itself in a measured window", () => {
    for (const [scrollTop, height, expected] of [
      [100, 200, null],
      [160, 200, 128],
      [0, 100, 92],
      [0, 0, null]
    ] as const) {
      assert.equal(cell.scrollTopToReveal({ scrollTop, height }), expected, `${scrollTop}`);
    }
  });
});
