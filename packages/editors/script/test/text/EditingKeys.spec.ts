// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { TextFormat } from "@jolly-pixel/asset.script/client";

// Import Internal Dependencies
import {
  deleteBackward,
  insertIndent,
  insertNewline,
  removeIndent,
  typeCharacter,
  type KeyCommand
} from "#src/text/EditingKeys.ts";
import { ScriptCaret } from "#src/text/ScriptCaret.ts";
import { TextLines } from "#src/text/TextLines.ts";

// CONSTANTS
const kTabs = new TextFormat({ indentStyle: "tab" });
const kFourSpaces = new TextFormat({ indentSize: 4 });

function press(
  marked: string,
  command: KeyCommand,
  format?: TextFormat
): string | null {
  const text = marked.replace(/[|^]/g, "");
  const head = marked.replaceAll("^", "").indexOf("|");
  const anchor = marked.includes("^") ? marked.replaceAll("|", "").indexOf("^") : head;
  const pressed = command(new TextLines(text, format), new ScriptCaret(anchor, head));
  if (pressed === null) {
    return null;
  }

  const { edit, caret } = pressed;
  const marks = caret.collapsed ? ["|", ""] : ["^", "|"];
  const [first, last] = caret.backward ? marks.toReversed() : marks;
  const result = edit.applyTo(text);

  return result.slice(0, caret.start) + first + result.slice(caret.start, caret.end) + last +
    result.slice(caret.end);
}

describe("EditingKeys", () => {
  test("typing closes brackets and quotes, and types over their closer", () => {
    const cases = [
      ["call|", "(", "call(|)"],
      ["  |", "{", "  {|}"],
      ["f(|)", "[", "f([|])"],
      ["const name = |;", "\"", "const name = \"|\";"],
      ["f(|)", ")", "f()|"],
      ["\"text|\"", "\"", "\"text\"|"],
      ["|value", "(", null],
      ["don|", "'", null],
      ["\"\\|", "\"", null],
      ["a|", "b", null],
      ["^)|", ")", null]
    ] as const;
    for (const [before, character, after] of cases) {
      assert.equal(
        press(before, (lines, caret) => typeCharacter(lines, caret, character)),
        after,
        `${character} in ${before}`
      );
    }
  });

  test("Backspace erases an empty pair at once", () => {
    const cases = [
      ["call(|)", "call|"],
      ["\"|\"", "|"],
      ["call(|x)", null],
      ["(x|)", null],
      ["(^)|", null]
    ] as const;
    for (const [before, after] of cases) {
      assert.equal(press(before, deleteBackward), after, before);
    }
  });

  test("Enter keeps the indentation, and indents after an opening bracket", () => {
    const cases = [
      ["  a|b", "  a\n  |b"],
      ["  if (ready) {|", "  if (ready) {\n    |"],
      ["  if (ready) {|}", "  if (ready) {\n    |\n  }"],
      ["call(|)", "call(\n  |\n)"]
    ];
    for (const [before, after] of cases) {
      assert.equal(press(before, insertNewline), after, before);
    }
  });

  test("Tab replaces a selection within one line, and shifts every selected line", () => {
    const cases = [
      ["a^bc|d", "a  |d"],
      ["^a\n  b\nc|", "^  a\n    b\n  c|"],
      ["|a\nb^", "|  a\n  b^"]
    ];
    for (const [before, after] of cases) {
      assert.equal(press(before, insertIndent), after, before);
    }
    assert.equal(press("^  a\n    b\n  c|", removeIndent), "^a\n  b\nc|");
  });

  test("Tab, Shift+Tab and Enter indent with the document's format", () => {
    assert.equal(press("a|", insertIndent, kTabs), "a\t|");
    assert.equal(press("a|", insertIndent, kFourSpaces), "a    |");
    assert.equal(press("        |b", removeIndent, kFourSpaces), "    |b");
    assert.equal(press("\t\t|b", removeIndent, kTabs), "\t|b");
    assert.equal(press("if (ready) {|}", insertNewline, kTabs), "if (ready) {\n\t|\n}");
  });
});
