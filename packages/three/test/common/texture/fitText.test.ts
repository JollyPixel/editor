// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createCanvas2D } from "#src/common/texture/Canvas2D.ts";
import { fitText } from "#src/common/texture/fitText.ts";
import { MOCK_GLYPH_WIDTH } from "../../fixtures/canvas.ts";

// CONSTANTS
const kFamily = "\u{1F469}‍\u{1F469}‍\u{1F467}";

describe("fitText", () => {
  const { context } = createCanvas2D(1, 1);

  test("returns a text that fits unchanged", () => {
    assert.strictEqual(
      fitText(context, "Spawn", 5 * MOCK_GLYPH_WIDTH),
      "Spawn"
    );
  });

  test("shortens an overflowing text to the longest prefix that fits with an ellipsis", () => {
    assert.strictEqual(
      fitText(context, "abcdefghij", 5 * MOCK_GLYPH_WIDTH),
      "abcd…"
    );
  });

  test("drops the whitespace before the ellipsis", () => {
    assert.strictEqual(
      fitText(context, "abc defghij", 5 * MOCK_GLYPH_WIDTH),
      "abc…"
    );
  });

  test("never splits a grapheme", () => {
    assert.strictEqual(
      fitText(context, kFamily.repeat(10), 24 * MOCK_GLYPH_WIDTH),
      `${kFamily.repeat(4)}…`
    );
  });
});
