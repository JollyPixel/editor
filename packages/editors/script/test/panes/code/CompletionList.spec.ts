// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CompletionList } from "#src/panes/code/CompletionList.ts";

// CONSTANTS
const kText = "this.actor.addCo;";
const kWordStart = kText.indexOf("addCo");

function completionList(
  names: string[]
): CompletionList | null {
  return CompletionList.from(kText, names.map((name) => {
    return {
      name,
      kind: "method",
      insertText: name,
      start: kWordStart,
      length: "addCo".length
    };
  }));
}

describe("CompletionList", () => {
  test("no completion makes no list", () => {
    assert.equal(completionList([]), null);
  });

  test("accepting replaces the typed word and leaves the caret after the inserted name", () => {
    const accepted = completionList(["addComponent", "addComponentAndGet"])?.move(1).accept();

    assert.equal(accepted?.edit.applyTo(kText), "this.actor.addComponentAndGet;");
    assert.equal(accepted?.caret.head, kWordStart + "addComponentAndGet".length);
  });

  test("moving past either end wraps around, the visible window following the selection", () => {
    const list = completionList(Array.from({ length: 30 }, (_, index) => `n${index}`));

    const moves = [[0, 0, 0], [15, 15, 10], [29, 29, 20], [-1, 29, 20], [30, 0, 0]];
    for (const [delta, selected, first] of moves) {
      const moved = list?.move(delta);
      assert.equal(moved?.chosen.name, `n${selected}`, `${delta}`);
      assert.equal(moved?.window(10).first, first, `${delta}`);
      assert.equal(moved?.window(10).items.length, 10, `${delta}`);
    }
  });
});
