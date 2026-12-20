// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ScriptDocument,
  TextEdit
} from "@jolly-pixel/asset.script/client";

// Import Internal Dependencies
import { SettledEdits } from "#src/text/SettledEdits.ts";

describe("SettledEdits", () => {
  test("reports once after a burst of edits, and not after dispose", (context) => {
    context.mock.timers.enable({ apis: ["setTimeout"] });
    const document = new ScriptDocument();
    document.load("a");
    let settled = 0;
    const edits = new SettledEdits(document, 100, () => settled++);

    document.edit(TextEdit.between(document.text, "ab"));
    context.mock.timers.tick(99);
    document.edit(TextEdit.between(document.text, "abc"));
    context.mock.timers.tick(99);
    assert.equal(settled, 0);
    context.mock.timers.tick(1);
    assert.equal(settled, 1);

    document.edit(TextEdit.between(document.text, "abcd"));
    edits.dispose();
    context.mock.timers.runAll();
    assert.equal(settled, 1);
  });
});
