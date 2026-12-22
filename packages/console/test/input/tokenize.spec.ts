// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  quote,
  tokenize
} from "#src/input/tokenize.ts";

test("tokenize splits on whitespace outside quotes and unescapes inside them", () => {
  const cases: [string, string[], boolean?][] = [
    ["   ", []],
    ["  brush.size   3 ", ["brush.size", "3"]],
    ["keybind.redo \"mod+y, mod+shift+z\"", ["keybind.redo", "mod+y, mod+shift+z"]],
    ["a \"say \\\"hi\\\"\"", ["a", "say \"hi\""]],
    ["a \"back\\\\slash\"", ["a", "back\\slash"]],
    ["a \"keep\\n\"", ["a", "keep\\n"]],
    ["a \"\"", ["a", ""]],
    ["a\tb", ["a", "b"]],
    ["a \"open quote", ["a", "open quote"], true],
    ["a \"", ["a", ""], true]
  ];

  for (const [line, values, unterminated = false] of cases) {
    const result = tokenize(line);

    assert.deepEqual(result.tokens.map((token) => token.value), values, line);
    assert.equal(result.unterminated, unterminated, line);
  }
});

test("tokenize reports the source range of each token, quotes included", () => {
  const line = "/set \"a b\" c";
  const { tokens } = tokenize(line);

  assert.deepEqual(
    tokens.map((token) => [line.slice(token.start, token.end), token.quoted]),
    [["/set", false], ["\"a b\"", true], ["c", false]]
  );
});

test("quote leaves a bare token alone and round-trips anything else", () => {
  assert.equal(quote("mod+z"), "mod+z");
  for (const value of ["a b", "say \"hi\"", "back\\slash", ""]) {
    assert.deepEqual(tokenize(quote(value)).tokens.map((token) => token.value), [value]);
  }
});
