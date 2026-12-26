// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { marked } from "marked";

// Import Internal Dependencies
import { leavesElementsOpen } from "#src/panes/markdown/blocks/rawHtml.ts";

describe("leavesElementsOpen", () => {
  test("flags only blocks that leave an element or comment open for a later block", () => {
    const cases = [
      ["<p align=\"center\">\n  <img src=\"banner.png\">\n</p>", false],
      ["Line<br>break and <span>inline</span>.", false],
      ["A <custom-icon /> and <hr/>.", false],
      ["Code `<b>` stays text.", false],
      ["```html\n<div>\n```", false],
      ["Hidden <!-- <div> --> comment.", false],
      ["<details>\n\nInside.\n\n</details>", true],
      ["Open <b>bold", true],
      ["Crossed <b><i>tags</b></i>.", true],
      ["Open <!-- comment\n\nstill open -->", true]
    ] as const;
    for (const [markdown, open] of cases) {
      assert.equal(marked.lexer(markdown).some(leavesElementsOpen), open, markdown);
    }
  });
});
