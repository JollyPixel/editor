// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { nothing } from "lit";

// Import Internal Dependencies
import { CompletionPopup } from "#src/panes/code/CompletionPopup.ts";
import { TextLines } from "#src/text/TextLines.ts";

describe("CompletionPopup", () => {
  test("closes when the caret stops accepting completions", async() => {
    const lines = new TextLines("ab");
    const field = {
      lines,
      insertionPoint: 2 as number | null,
      apply: () => true
    };
    const popup = new CompletionPopup({ requestUpdate: () => undefined } as never, {
      questions: () => {
        return {
          completions: () => Promise.resolve([{
            name: "abacus",
            kind: "var",
            insertText: "abacus",
            start: 0,
            length: 2
          }])
        };
      },
      field
    });
    const layout = { lines, top: () => "0px" };

    popup.suggest();
    await new Promise(setImmediate);
    assert.notEqual(popup.render(layout), nothing);

    field.insertionPoint = null;
    popup.refresh();
    assert.equal(popup.render(layout), nothing);
  });
});
