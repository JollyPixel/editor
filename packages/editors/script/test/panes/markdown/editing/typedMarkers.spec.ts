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
    assert.deepEqual(
      ["#", "##", "###", ">", "-", "*", "+", "1.", "1)"].map(typedBlockType),
      [
        "heading-1",
        "heading-2",
        "heading-3",
        "quote",
        "bullet-list",
        "bullet-list",
        "bullet-list",
        "ordered-list",
        "ordered-list"
      ]
    );
    assert.equal(typedBlockType("2."), null);
    assert.equal(typedBlockType("a #"), null);
    assert.equal(typedBlockType(""), null);
  });

  test("read the language of a fence", () => {
    assert.equal(typedFenceLanguage("```ts"), "ts");
    assert.equal(typedFenceLanguage("```"), "");
    assert.equal(typedFenceLanguage("```ts title"), null);
    assert.equal(typedFenceLanguage("``"), null);
  });
});
