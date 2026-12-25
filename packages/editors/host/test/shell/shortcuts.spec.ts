// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  forwardPlayShortcut,
  playShortcut
} from "#src/shell/playShortcut.ts";
import {
  forwardWindowShortcut,
  isWindowShortcut,
  windowShortcutLabel
} from "#src/shell/windowShortcut.ts";

function press(
  init: KeyboardEventInit
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { ...init, cancelable: true });
  window.dispatchEvent(event);

  return event;
}

describe("shell shortcuts", () => {
  test("F5 plays the game, with Ctrl or Cmd the scene, and nothing with another modifier or key", () => {
    for (const [init, scope] of [
      [{ key: "F5" }, "game"],
      [{ key: "F5", ctrlKey: true }, "scene"],
      [{ key: "F5", metaKey: true }, "scene"],
      [{ key: "F5", shiftKey: true }, null],
      [{ key: "F5", altKey: true }, null],
      [{ key: "F6" }, null]
    ] as const) {
      assert.equal(playShortcut(new KeyboardEvent("keydown", init)), scope, JSON.stringify(init));
    }
  });

  test("Mod+Shift+O is the window shortcut of each platform", () => {
    for (const [apple, modifiers, expected] of [
      [false, { ctrlKey: true }, true],
      [true, { metaKey: true }, true],
      [false, { metaKey: true }, false],
      [true, { ctrlKey: true }, false],
      [false, {}, false],
      [false, { ctrlKey: true, shiftKey: false }, false],
      [false, { ctrlKey: true, altKey: true }, false],
      [false, { ctrlKey: true, code: "KeyP" }, false]
    ] as const) {
      const event = new KeyboardEvent("keydown", { code: "KeyO", shiftKey: true, ...modifiers });
      assert.equal(isWindowShortcut(event, { apple }), expected, JSON.stringify([apple, modifiers]));
    }
    assert.equal(windowShortcutLabel({ apple: false }), "Ctrl+Shift+O");
    assert.equal(windowShortcutLabel({ apple: true }), "⇧⌘O");
  });

  test("a forwarded shortcut cancels its default until released, and leaves other keys alone", () => {
    const forwarded: string[] = [];
    const releases = [
      forwardPlayShortcut((scope) => forwarded.push(scope)),
      forwardWindowShortcut(() => forwarded.push("window"))
    ];
    const chords = [
      { key: "F5", ctrlKey: true },
      { code: "KeyO", ctrlKey: true, shiftKey: true },
      { key: "F6", code: "F6" }
    ];

    const prevented = chords.map((chord) => press(chord).defaultPrevented);
    for (const release of releases) {
      release();
    }
    chords.forEach(press);

    assert.deepEqual(prevented, [true, true, false]);
    assert.deepEqual(forwarded, ["scene", "window"]);
  });
});
