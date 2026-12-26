// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Internal Dependencies
import {
  ArticleScroll,
  type BlockBox
} from "#src/panes/markdown/ArticleScroll.ts";

function stacked(
  scrolled: number,
  heights: readonly number[],
  gap = 0
): BlockBox[] {
  let top = gap - scrolled;

  return heights.map((height) => {
    const box = {
      top,
      height
    };
    top += height + gap;

    return box;
  });
}

describe("ArticleScroll", () => {
  test("reads the block under the reading line and how far into it the line is", () => {
    const cases: [string, BlockBox[], number, number][] = [
      ["inside a block", stacked(150, [100, 200, 100]), 1, 0.25],
      ["above the first block", stacked(0, [100, 100], 20), 0, -0.2],
      ["below the last block", stacked(500, [100, 200]), 1, 1],
      ["without blocks", [], 0, 0],
      ["past a block without height", [{ top: 5, height: 0 }, { top: 5, height: 100 }], 1, -0.05]
    ];
    for (const [name, boxes, block, offset] of cases) {
      assert.deepEqual(ArticleScroll.reading(boxes).toJSON(), { block, offset }, name);
    }
  });

  test("is already reached where it was read", () => {
    for (const scrolled of [0, 150, 290]) {
      const boxes = stacked(scrolled, [100, 200, 100], 20);

      assert.ok(Math.abs(ArticleScroll.reading(boxes).distance(boxes)) < 0.5, `scrolled by ${scrolled}`);
    }
  });

  test("measures the way to its block in another layout, or to the last one", () => {
    const scroll = ArticleScroll.reading(stacked(150, [100, 200, 100]));

    assert.equal(scroll.distance(stacked(0, [300, 400, 100])), 400);
    assert.equal(new ArticleScroll(7, 0.5).distance(stacked(0, [100, 200])), 200);
    assert.equal(scroll.distance([]), 0);
  });
});
