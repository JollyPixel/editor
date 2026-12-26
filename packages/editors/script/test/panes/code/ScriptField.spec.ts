// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ScriptDocument,
  TextEdit
} from "@jolly-pixel/asset.script/client";
import { RoomGrants } from "@jolly-pixel/network/client";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { SCRIPT_CAPABILITY_TABLE } from "#src/access/ScriptAccess.ts";
import { ScriptField } from "#src/panes/code/ScriptField.ts";
import { insertIndent } from "#src/text/EditingKeys.ts";
import { ScriptCaret } from "#src/text/ScriptCaret.ts";

function fieldOn(
  text: string
) {
  const script = new ScriptDocument();
  script.load(text);
  const room = new FakeRoom();
  const textarea = document.createElement("textarea");
  const field = new ScriptField({
    textarea: () => textarea,
    scroller: () => null
  });
  const detach = field.attach({
    document: script,
    access: new RoomGrants(room, SCRIPT_CAPABILITY_TABLE)
  });

  return {
    detach,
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

  test("no edit path writes once only the presence may be", () => {
    const { field, room, script, textarea } = fieldOn("ab");
    field.press(insertIndent);
    const text = script.text;
    const completion = {
      edit: TextEdit.insertion(0, "X"),
      caret: ScriptCaret.collapsed(1)
    };

    room.changeRights({ $presence: "write", edited: "read", "lint-requested": "read" });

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
    field.place(new ScriptCaret(0, 11));
    assert.equal(field.insertionPoint, null);

    script.load("short");
    assert.deepEqual(field.caret, new ScriptCaret(0, 5));
    field.place(ScriptCaret.collapsed(1));
    assert.equal(field.insertionPoint, 1);
  });

  test("a detached script is neither followed nor written", () => {
    const { detach, field, script, textarea } = fieldOn("ab");

    detach();
    script.applyRemote(TextEdit.insertion(0, "x"));
    assert.equal(textarea.value, "ab");
    assert.equal(field.press(insertIndent), false);
    assert.equal(script.text, "xab");
  });
});
