// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ScriptDocument } from "#src/model/ScriptDocument.ts";
import { TextEdit } from "#src/model/TextEdit.ts";

test("a burst undoes as one step, a pause or an undo ends it, and a new edit clears the redo steps", (t) => {
  t.mock.timers.enable({ apis: ["Date"] });
  const document = new ScriptDocument();
  function type(
    text: string
  ): void {
    document.edit(TextEdit.insertion(document.text.length, text));
  }

  type("a");
  t.mock.timers.tick(100);
  type("b");
  t.mock.timers.tick(2_000);
  type("c");
  for (const [move, text] of [["undo", "ab"], ["undo", ""], ["redo", "ab"], ["redo", "abc"]] as const) {
    assert.equal(document[move](), true);
    assert.equal(document.text, text);
  }

  for (const text of ["d", "e"]) {
    type(text);
    assert.equal(document.redo(), false);
    document.undo();
    assert.equal(document.text, "abc");
  }

  type("f");
  document.applyRemote(TextEdit.deletion(3, "f"));
  document.undo();
  assert.equal(document.text, "ab", "skips a step a peer already reverted");

  document.load("loaded");
  assert.equal(document.undo(), false);
  assert.equal(document.redo(), false);
  assert.equal(document.text, "loaded");
});
