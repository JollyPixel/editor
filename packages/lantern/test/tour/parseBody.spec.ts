// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { parseBody } from "#src/tour/parseBody.ts";
import { TourKeys } from "#src/tour/TourKeys.ts";

// CONSTANTS
const kBound: Record<string, readonly string[]> = {
  forward: ["Z", "↑"],
  down: []
};

describe("parseBody", () => {
  const keys = new TourKeys();
  keys.provide("camera", (action) => kBound[action]);

  const bodies: Array<[string, string, string[][]]> = [
    ["starts a paragraph at each blank line, not at a single line break",
      "Pick a block.\nAny block.\n\n\nThen place it.\n",
      [["text:Pick a block.\nAny block."], ["text:Then place it."]]],
    ["renders backtick spans as keys", "Press `Ctrl+K` or `F1`.",
      [["text:Press ", "kbd:Ctrl+K", "text: or ", "kbd:F1", "text:."]]],
    ["keeps an unmatched backtick as text", "a ` b", [["text:a ` b"]]],
    ["replaces a placeholder with the first key bound to the action", "`{camera.forward}` flies",
      [["kbd:Z", "text: flies"]]],
    ["marks a placeholder whose action has no key as unbound", "`{camera.down}`", [["unbound:unbound"]]],
    ["keeps a placeholder no namespace resolves as written", "`{camera.jump}` `{map.tool.brush}` `{jump}`",
      [["kbd:{camera.jump}", "text: ", "kbd:{map.tool.brush}", "text: ", "kbd:{jump}"]]]
  ];
  for (const [name, body, expected] of bodies) {
    test(name, () => {
      assert.deepEqual(
        parseBody(body, keys).map((spans) => spans.map(({ kind, text }) => `${kind}:${text}`)),
        expected
      );
    });
  }
});

test("TourKeys resolves a namespace until its latest provider is released", () => {
  const keys = new TourKeys();
  const releaseFirst = keys.provide("map", () => ["W"]);
  const release = keys.provide("map", (action) => [action]);

  releaseFirst();
  assert.deepEqual(keys.labels("map.tool.brush"), ["tool.brush"]);

  release();
  assert.equal(keys.labels("map.tool.brush"), undefined);
});
