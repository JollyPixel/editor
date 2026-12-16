// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  inputHistoryStep,
  keyHistoryStep,
  type HistoryStep
} from "#src/text/historyStep.ts";

describe("keyHistoryStep", () => {
  const presses: [string, KeyboardEventInit, HistoryStep | null][] = [
    ["Ctrl+Z", { key: "z", ctrlKey: true }, "undo"],
    ["Cmd+Shift+Z", { key: "Z", metaKey: true, shiftKey: true }, "redo"],
    ["Ctrl+Y", { key: "y", ctrlKey: true }, "redo"],
    ["Z", { key: "z" }, null],
    ["Ctrl+Alt+Z", { key: "z", ctrlKey: true, altKey: true }, null],
    ["Ctrl+A", { key: "a", ctrlKey: true }, null]
  ];
  for (const [name, init, step] of presses) {
    test(`${name} means ${step ?? "nothing"}`, () => {
      assert.equal(keyHistoryStep(new KeyboardEvent("keydown", init)), step);
    });
  }
});

describe("inputHistoryStep", () => {
  test("reads the steps the browser menu asks for", () => {
    assert.deepEqual(
      ["historyUndo", "historyRedo", "insertText"].map((inputType) => inputHistoryStep({ inputType })),
      ["undo", "redo", null]
    );
  });
});
