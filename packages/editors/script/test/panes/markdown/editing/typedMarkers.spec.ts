// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  typedBlockType,
  typedFenceLanguage
} from "#src/panes/markdown/editing/typedMarkers.ts";

describe("typed markers", () => {
  test("name the block their text starts", () => {
    const cases = {
      "heading-1": ["#"],
      "heading-2": ["##"],
      "heading-3": ["###"],
      quote: [">"],
      "bullet-list": ["-", "*", "+"],
      "ordered-list": ["1.", "1)"],
      null: ["2.", "a #", ""]
    };
    for (const [type, markers] of Object.entries(cases)) {
      for (const marker of markers) {
        assert.equal(String(typedBlockType(marker)), type, marker);
      }
    }
  });

  test("read the language of a fence", () => {
    assert.deepEqual(
      ["```ts", "```", "```ts title", "``"].map(typedFenceLanguage),
      ["ts", "", null, null]
    );
  });
});
