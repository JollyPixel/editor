// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CodeBlock } from "#src/panes/markdown/blocks/CodeBlock.ts";
import { readBlock } from "#src/panes/markdown/blocks/readBlock.ts";
import { EditedCode } from "#src/panes/markdown/editing/EditedCode.ts";

describe("EditedCode", () => {
  test("colors each edited block once the caret is out of it", (context) => {
    const blocks = ["one", "two"].map(() => CodeBlock.create("ts"));
    const line = document.createElement("p");
    document.body.append(...blocks.map(({ element }) => element), line);
    context.after(() => document.body.replaceChildren());
    let runs = 0;
    const code = new EditedCode({
      blocks: {
        holding: (node) => (node instanceof HTMLElement ? readBlock(node) : null)
      },
      transaction: {
        run: (change) => {
          runs++;
          change();
        }
      }
    });
    function colored(): boolean[] {
      return blocks.map(({ element }) => element.querySelector(".token-keyword") !== null);
    }

    for (const { element } of blocks) {
      element.querySelector("code")?.replaceChildren("return 1;\n");
      code.note(element);
    }
    code.note(line);
    code.recolor(blocks[1].element);
    assert.deepEqual(colored(), [true, false]);

    code.recolor(null);
    assert.deepEqual(colored(), [true, true]);

    code.recolor(null);
    assert.equal(runs, 2);
  });
});
