// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  commentToggle,
  deleteLines,
  duplicateLines,
  moveLinesDown,
  moveLinesUp
} from "#src/text/LineCommands.ts";
import type { KeyCommand } from "#src/text/EditingKeys.ts";
import { press } from "../helpers/pressKeys.ts";

function assertPresses(
  command: KeyCommand,
  cases: readonly (readonly [string, string | null])[]
): void {
  for (const [before, after] of cases) {
    assert.equal(press(before, command), after, JSON.stringify(before));
  }
}

describe("LineCommands", () => {
  test("toggles a comment at the lowest indent of the selected lines, blank ones aside", () => {
    assertPresses(commentToggle("//"), [
      ["  let a|;", "  // let a|;"],
      ["|let a;", "// |let a;"],
      ["  // let a|;", "  let a|;"],
      ["//let a|;", "let a|;"],
      ["^  if (a) {\n\n    b();\n  }|", "^  // if (a) {\n\n  //   b();\n  // }|"],
      ["^  // a\n\n    //b|", "^  a\n\n    b|"],
      ["^// a\nb|", "^// // a\n// b|"],
      ["a\n|\nb", "a\n// |\nb"]
    ]);
    assert.equal(press("a|: 1", commentToggle("#")), "# a|: 1");
  });

  test("moves the selected lines past their neighbor, and stops at either end", () => {
    assertPresses(moveLinesUp, [
      ["a\nb|b\nc", "b|b\na\nc"],
      ["a\n^b\nc|", "^b\nc|\na"],
      ["a|\nb", null]
    ]);
    assertPresses(moveLinesDown, [
      ["a|a\nb\nc", "b\na|a\nc"],
      ["^a\nb|\nc", "c\n^a\nb|"],
      ["^a\n|b", "b\n^a|"],
      ["a\nb|", null]
    ]);
  });

  test("duplicates the selected lines below and moves the caret to the copy", () => {
    assertPresses(duplicateLines, [
      ["a|b\nc", "ab\na|b\nc"],
      ["^a\nb|", "a\nb\n^a\nb|"],
      ["|", "\n|"]
    ]);
  });

  test("deletes the selected lines and keeps the caret's column on the next one", () => {
    assertPresses(deleteLines, [
      ["abc\nde|f\nghi", "abc\ngh|i"],
      ["abc\nde|f", "ab|c"],
      ["abc|\nd", "d|"],
      ["^a\nb|\nc", "c|"],
      ["abc|", "|"]
    ]);
  });
});
