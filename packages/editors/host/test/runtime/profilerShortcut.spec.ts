// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  listenProfilerShortcut,
  isProfilerShortcut,
  profilerShortcutLabel
} from "#src/runtime/profilerShortcut.ts";

describe("profiler shortcut", () => {
  test("reads Ctrl+Shift+P, or Cmd+Shift+P on Apple platforms", () => {
    const event = {
      code: "KeyP",
      key: "P",
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      shiftKey: true
    };

    assert.equal(isProfilerShortcut(event, { apple: false }), true);
    assert.equal(isProfilerShortcut(event, { apple: true }), false);
    assert.equal(isProfilerShortcut({ ...event, shiftKey: false }, { apple: false }), false);
    assert.equal(profilerShortcutLabel({ apple: false }), "Ctrl+Shift+P");
  });

  test("forwards the chord until stopped, ignoring repeats", () => {
    let toggles = 0;
    const stop = listenProfilerShortcut(() => toggles++);
    function press(
      repeat: boolean
    ): void {
      window.dispatchEvent(new KeyboardEvent("keydown", {
        code: "KeyP",
        ctrlKey: true,
        shiftKey: true,
        repeat
      }));
    }

    press(false);
    press(true);
    stop();
    press(false);

    assert.equal(toggles, 1);
  });
});
