// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { TextFormat } from "@jolly-pixel/asset.script/client";

// Import Internal Dependencies
import { revealedPosition } from "#src/text/revealKey.ts";
import { TextLines } from "#src/text/TextLines.ts";

// CONSTANTS
const kText = "let a;\n\tx = 1;";
const kSecondLine = "let a;\n".length;

describe("TextLines", () => {
  test("offsetAt finds the character drawn at a visual column, a tab covering its whole stop", () => {
    const lines = new TextLines(kText);
    const cases = [
      [0, 4, 4],
      [1, 0, kSecondLine],
      [1, 1, kSecondLine],
      [1, 2, kSecondLine + 1],
      [0, 6, null],
      [2, 0, null]
    ] as const;
    for (const [line, column, offset] of cases) {
      assert.equal(lines.offsetAt(line, column), offset, `${line}:${column}`);
    }
  });

  test("a tab reaches the next stop of the document's tab width", () => {
    const lines = new TextLines("\tx\nab\tx", new TextFormat({ tabWidth: 4 }));

    assert.equal(lines.visualColumn({ line: 0, column: 1 }), 4);
    assert.equal(lines.visualColumn({ line: 1, column: 3 }), 4);
  });

  test("guides span the indent, and cross blank lines between two indented ones", () => {
    const lines = new TextLines("if {\n    a\n\n  \n  b\n\n}");

    assert.deepEqual(lines.range.map((line) => lines.guideWidth(line)), [0, 4, 2, 2, 2, 0, 0]);
  });

  test("marks every space, and a tab over its whole stop", () => {
    const lines = new TextLines("\ta b\t", new TextFormat({ tabWidth: 4 }));

    assert.equal(lines.whitespaceMarks(0), "→    · →");
  });

  test("clampedOffset finds a line and column, clamped inside the text", () => {
    const lines = new TextLines(kText);
    const cases = [
      [1, 2, kSecondLine + 2],
      [0, 40, "let a;".length],
      [9, 0, kSecondLine],
      [-1, -1, 0]
    ];
    for (const [line, column, offset] of cases) {
      assert.equal(lines.clampedOffset({ line, column }), offset, `${line}:${column}`);
    }
  });
});

describe("revealedPosition", () => {
  test("reads a one-based line:column key as a zero-based position, and no other key", () => {
    assert.deepEqual(revealedPosition("12:5"), { line: 11, column: 4 });
    for (const key of ["hero", "12", "12:5:1"]) {
      assert.equal(revealedPosition(key), null, key);
    }
  });
});
