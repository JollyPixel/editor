// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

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
    const scroll = ArticleScroll.reading(stacked(150, [100, 200, 100]));

    assert.deepEqual(scroll.toJSON(), {
      block: 1,
      offset: 0.25
    });
  });

  test("reads a line above the first block as a negative offset into it", () => {
    const scroll = ArticleScroll.reading(stacked(0, [100, 100], 20));

    assert.deepEqual(scroll.toJSON(), {
      block: 0,
      offset: -0.2
    });
  });

  test("reads the end of the last block once every block is above the line", () => {
    const scroll = ArticleScroll.reading(stacked(500, [100, 200]));

    assert.deepEqual(scroll.toJSON(), {
      block: 1,
      offset: 1
    });
  });

  test("reads the top of an article without blocks", () => {
    assert.deepEqual(ArticleScroll.reading([]).toJSON(), {
      block: 0,
      offset: 0
    });
  });

  test("skips blocks without height", () => {
    const scroll = ArticleScroll.reading([
      { top: 0, height: 0 },
      { top: -50, height: 100 }
    ]);

    assert.deepEqual(scroll.toJSON(), {
      block: 1,
      offset: 0.5
    });
  });

  for (const scrolled of [0, 150, 290]) {
    test(`is already reached where it was read, scrolled by ${scrolled}`, () => {
      const boxes = stacked(scrolled, [100, 200, 100], 20);

      assert.ok(Math.abs(ArticleScroll.reading(boxes).distance(boxes)) < 0.5);
    });
  }

  test("measures the way to the same reading in an article laid out narrower", () => {
    const scroll = ArticleScroll.reading(stacked(150, [100, 200, 100]));

    assert.equal(scroll.distance(stacked(0, [300, 400, 100])), 400);
  });

  test("goes to the last block when the article holds fewer blocks", () => {
    const scroll = new ArticleScroll(7, 0.5);

    assert.equal(scroll.distance(stacked(0, [100, 200])), 200);
    assert.equal(scroll.distance([]), 0);
  });
});
