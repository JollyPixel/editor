// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ScriptDocument,
  TextEdit
} from "@jolly-pixel/asset.script/client";
import type { Right } from "@jolly-pixel/network/client";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { ScriptField } from "#src/panes/code/ScriptField.ts";
import { insertIndent } from "#src/text/EditingKeys.ts";
import { ScriptCaret } from "#src/text/ScriptCaret.ts";
import { scriptGrants } from "../../helpers/scriptAccess.ts";

function fieldOn(
  text: string,
  right: Right = "write"
) {
  const script = new ScriptDocument();
  script.load(text);
  const room = new FakeRoom({ right });
  const textarea = document.createElement("textarea");
  const field = new ScriptField({
    textarea: () => textarea,
    scroller: () => null
  });
  field.attach({
    document: script,
    access: scriptGrants(room)
  });

  return {
    field,
    room,
    script,
    textarea
  };
}

describe("ScriptField", () => {
  test("shows the script, and writes what is typed", () => {
    const { field, script, textarea } = fieldOn("ab");
    let edited = 0;
    field.on("edited", () => edited++);

    textarea.value = "aXb";
    textarea.setSelectionRange(2, 2);

    assert.equal(field.input(), true);
    assert.equal(script.text, "aXb");
    assert.equal(field.lines.text, "aXb");
    assert.equal(textarea.selectionStart, 2);
    assert.equal(edited, 1);
  });

  test("no edit path writes once the rights are gone", () => {
    const { field, room, script, textarea } = fieldOn("ab");
    field.press(insertIndent);
    const text = script.text;
    const completion = {
      edit: TextEdit.insertion(0, "X"),
      caret: ScriptCaret.collapsed(1)
    };

    room.changeRights("read");

    assert.equal(field.readOnly, true);
    assert.equal(field.insertionPoint, null);
    assert.equal(field.apply(completion), false);
    assert.equal(field.press(insertIndent), false);
    field.travel("undo");
    textarea.value = "typed";
    assert.equal(field.input(), false);
    assert.equal(script.text, text);
    assert.equal(textarea.value, text);
  });

  test("a peer's edit moves the selection with its text", () => {
    const { field, script, textarea } = fieldOn("one two");
    field.place(new ScriptCaret(7, 4));

    script.applyRemote(TextEdit.insertion(0, "zero "));

    assert.equal(textarea.value, "zero one two");
    assert.deepEqual(field.caret, new ScriptCaret(12, 9));
  });

  test("undo and redo put the caret where the text changed", () => {
    const { field, script } = fieldOn("ab");
    field.place(ScriptCaret.collapsed(1));
    field.press(insertIndent);
    const indented = script.text;
    field.place(ScriptCaret.collapsed(0));

    field.travel("undo");
    assert.deepEqual([script.text, field.caret?.head], ["ab", 1]);

    field.travel("redo");
    assert.deepEqual([script.text, field.caret?.head], [indented, indented.length - 1]);
  });

  test("a reloaded script keeps the caret inside its text", () => {
    const { field, script } = fieldOn("a long line");
    field.place(ScriptCaret.collapsed(11));

    script.load("short");

    assert.equal(field.caret?.head, 5);
  });

  test("completes at a collapsed caret only", () => {
    const { field } = fieldOn("ab");

    field.place(ScriptCaret.collapsed(1));
    assert.equal(field.insertionPoint, 1);
    field.place(new ScriptCaret(0, 2));
    assert.equal(field.insertionPoint, null);
  });
});
