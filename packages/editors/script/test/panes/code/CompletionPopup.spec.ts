// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { nothing } from "lit";

// Import Internal Dependencies
import { CompletionPopup } from "#src/panes/code/CompletionPopup.ts";
import {
  CODE_PREFERENCES,
  type CodePreferences
} from "#src/preferences.ts";
import type { KeyEdit } from "#src/text/EditingKeys.ts";
import { TextLines } from "#src/text/TextLines.ts";

function popupOn(
  text: string,
  preferences: Pick<CodePreferences, "completions" | "acceptOnEnter"> = CODE_PREFERENCES.defaults
) {
  const lines = new TextLines(text);
  const applied: string[] = [];
  const field = {
    lines,
    insertionPoint: text.length as number | null,
    apply: ({ edit }: KeyEdit) => {
      applied.push(edit.applyTo(text));

      return true;
    }
  };
  const popup = new CompletionPopup({ requestUpdate: () => undefined } as never, {
    questions: () => {
      return {
        completions: () => Promise.resolve(["abacus", "abbey"].map((name) => {
          return { name, kind: "var", insertText: name, start: 0, length: text.length };
        }))
      };
    },
    field,
    preferences: () => preferences
  });

  return {
    applied,
    field,
    popup,
    open: async() => {
      await new Promise(setImmediate);

      return popup.render({ lines, top: () => "0px" }) !== nothing;
    }
  };
}

describe("CompletionPopup", () => {
  test("closes when the caret stops accepting completions", async() => {
    const { field, popup, open } = popupOn("ab");

    popup.suggest();
    assert.equal(await open(), true);

    field.insertionPoint = null;
    popup.refresh();
    assert.equal(await open(), false);
  });

  test("opens as a word is typed, and closes on anything else", async() => {
    const { popup, open } = popupOn("ab");
    const inputs = [
      ["deleteContentBackward", null, false],
      ["insertText", "b", true],
      ["deleteContentBackward", null, true],
      ["insertText", " ", false],
      ["insertText", ".", true],
      ["insertFromPaste", "b", false]
    ] as const;
    for (const [index, [inputType, data, expected]] of inputs.entries()) {
      popup.input(new InputEvent("input", { inputType, data }));
      assert.equal(await open(), expected, `input ${index}`);
    }
  });

  test("keys walk the list, accept the chosen completion or close it", async() => {
    const { applied, field, popup, open } = popupOn("ab");
    function press(
      key: string,
      init: KeyboardEventInit = {}
    ): boolean {
      return popup.key(new KeyboardEvent("keydown", { key, ...init }));
    }

    assert.equal(press("Enter"), false);
    assert.equal(press(" ", { code: "Space", ctrlKey: true }), true);
    assert.equal(await open(), true);
    assert.deepEqual([press("a"), press("ArrowDown", { altKey: true })], [false, false]);
    for (const key of ["ArrowDown", "ArrowUp", "ArrowUp", "Enter"]) {
      assert.equal(press(key), true, key);
    }
    assert.deepEqual([applied, await open()], [["abbey"], false]);

    popup.suggest();
    assert.equal(await open(), true);
    assert.equal(press("Escape"), true);
    assert.equal(await open(), false);

    popup.suggest();
    await open();
    field.lines = new TextLines("abc");
    press("Tab");
    assert.deepEqual(applied, ["abbey"]);
  });

  test("waits for Ctrl+Space and leaves Enter to the text when asked to", async() => {
    const { applied, popup, open } = popupOn("ab", {
      completions: "manual",
      acceptOnEnter: false
    });
    const typed = new InputEvent("input", { inputType: "insertText", data: "b" });

    popup.input(typed);
    assert.equal(await open(), false);

    popup.suggest();
    await open();
    popup.input(typed);
    assert.equal(await open(), true);

    assert.equal(popup.key(new KeyboardEvent("keydown", { key: "Enter" })), false);
    assert.deepEqual([applied, await open()], [[], false]);
  });
});
