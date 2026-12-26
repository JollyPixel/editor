// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  inputHistoryStep,
  keyHistoryStep
} from "#src/text/historyStep.ts";

describe("historyStep", () => {
  test("reads the steps the keyboard asks for", () => {
    const presses: [KeyboardEventInit, string | null][] = [
      [{ key: "z", ctrlKey: true }, "undo"],
      [{ key: "Z", metaKey: true, shiftKey: true }, "redo"],
      [{ key: "y", ctrlKey: true }, "redo"],
      [{ key: "z" }, null],
      [{ key: "z", ctrlKey: true, altKey: true }, null],
      [{ key: "a", ctrlKey: true }, null]
    ];
    for (const [init, step] of presses) {
      assert.equal(keyHistoryStep(new KeyboardEvent("keydown", init)), step, JSON.stringify(init));
    }
  });

  test("reads the steps the browser menu asks for", () => {
    assert.deepEqual(
      ["historyUndo", "historyRedo", "insertText"].map((inputType) => inputHistoryStep({ inputType })),
      ["undo", "redo", null]
    );
  });
});
