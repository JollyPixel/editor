// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { highlightLine } from "#src/script/highlightLine.ts";
import { scanLine } from "#src/script/scanScript.ts";

function pieces(
  text: string,
  valueType?: "number",
  errors: Array<{ start: number; end: number; }> = []
): string {
  return highlightLine(scanLine(text), valueType, errors)
    .map((piece) => `${piece.kind ?? "-"}${piece.error ? "!" : ""}<${piece.text}>`)
    .join("");
}

test("highlightLine colors a value by its variable type, and whole comments and sections", () => {
  assert.equal(
    pieces("  size =  4 ", "number"),
    "-<  >key<size>-< >operator<=>-<  >value-number<4>-< >"
  );
  assert.equal(pieces("nope = 4"), "key<nope>-< >operator<=>-< >value<4>");
  assert.equal(pieces("; size <number>"), "comment<; size <number>>");
  assert.equal(pieces(" [brush] "), "-< >section<[brush]>-< >");
  assert.equal(pieces("   "), "-<   >");
  assert.equal(pieces("just words"), "-<just words>");
});

test("highlightLine marks the characters an error covers, splitting the tokens it crosses", () => {
  assert.equal(
    pieces("size = big", "number", [{ start: 5, end: 9 }]),
    "key<size>-< >operator!<=>-!< >value-number!<bi>value-number<g>"
  );
  assert.equal(pieces("just words", undefined, [{ start: 0, end: 10 }]), "-!<just words>");
});
