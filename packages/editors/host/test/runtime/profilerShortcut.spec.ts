// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  isProfilerShortcut,
  listenProfilerShortcut,
  profilerShortcutLabel
} from "#src/runtime/profilerShortcut.ts";

// CONSTANTS
const kChord = {
  code: "KeyP",
  key: "P",
  ctrlKey: true,
  metaKey: false,
  altKey: false,
  shiftKey: true
};

describe("profiler shortcut", () => {
  test("reads Ctrl+Shift+P, or Cmd+Shift+P on Apple platforms", () => {
    assert.equal(isProfilerShortcut(kChord, { apple: false }), true);
    assert.equal(isProfilerShortcut(kChord, { apple: true }), false);
    assert.equal(isProfilerShortcut({ ...kChord, shiftKey: false }, { apple: false }), false);
    assert.equal(profilerShortcutLabel({ apple: false }), "Ctrl+Shift+P");
  });

  test("forwards the chord until stopped, ignoring repeats", () => {
    let toggles = 0;
    const stop = listenProfilerShortcut(() => toggles++);
    for (const repeat of [false, true]) {
      window.dispatchEvent(new KeyboardEvent("keydown", { ...kChord, repeat }));
    }
    assert.equal(toggles, 1);

    stop();
    window.dispatchEvent(new KeyboardEvent("keydown", kChord));
    assert.equal(toggles, 1);
  });
});
