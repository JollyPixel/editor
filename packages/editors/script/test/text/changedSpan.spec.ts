// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { changedSpan } from "#src/text/changedSpan.ts";

describe("changedSpan", () => {
  test("spans only what differs, the shared suffix never overlapping the shared prefix", () => {
    const cases = [
      ["let a = 1;", "let b = 1;", [4, 5, 5]],
      ["same", "same", [4, 4, 4]],
      ["aa", "aaa", [2, 2, 3]],
      ["aaa", "aa", [2, 3, 2]]
    ] as const;
    for (const [before, after, [start, beforeEnd, afterEnd]] of cases) {
      assert.deepEqual(changedSpan(before, after), { start, beforeEnd, afterEnd }, `${before} > ${after}`);
    }
  });

  test("compares items of different types through the given predicate", () => {
    const tokens = [{ raw: "# Title" }, { raw: "Body" }, { raw: "End" }];
    const blocks = ["# Title", "Edited", "End"];

    assert.deepEqual(changedSpan(tokens, blocks, (token, block) => token.raw === block), {
      start: 1,
      beforeEnd: 2,
      afterEnd: 2
    });
  });
});
