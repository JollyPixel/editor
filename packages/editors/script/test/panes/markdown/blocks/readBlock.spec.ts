// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Island } from "#src/panes/markdown/blocks/Island.ts";
import {
  isBlock,
  readBlock
} from "#src/panes/markdown/blocks/readBlock.ts";

describe("readBlock", () => {
  test("only text flows into the block beside it", () => {
    const blocks = [
      document.createElement("p"),
      document.createElement("blockquote"),
      document.createElement("pre"),
      Island.wrap([document.createElement("table")])
    ].map(readBlock);

    assert.deepEqual(
      blocks.map(({ kind, flows }) => [kind, flows]),
      [["text", true], ["text", true], ["code", false], ["island", false]]
    );
  });

  test("text holding nothing but an image is not empty", () => {
    const line = document.createElement("p");
    line.append(document.createElement("br"));
    assert.equal(readBlock(line).empty, true);

    line.append(document.createElement("img"));
    assert.equal(readBlock(line).empty, false);
  });

  test("a bare text node or a foreign element is no block", () => {
    assert.equal(isBlock(document.createTextNode("text")), false);
    assert.equal(isBlock(document.createElement("div")), false);
    assert.equal(isBlock(Island.wrap([])), true);
  });
});
