// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { KeyChordEvent } from "@jolly-pixel/controls";

// Import Internal Dependencies
import {
  forwardWindowShortcut,
  isWindowShortcut,
  windowShortcutLabel
} from "#src/shell/windowShortcut.ts";
import { parseFrameMessage } from "#src/shell/protocol.ts";
import { shellChannel } from "../helpers/shell.ts";

function chord(
  modifiers: Partial<KeyChordEvent>
): KeyChordEvent {
  return {
    code: "KeyO",
    key: "O",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: true,
    ...modifiers
  };
}

describe("isWindowShortcut", () => {
  const cases: [string, boolean, Partial<KeyChordEvent>, boolean][] = [
    ["Ctrl+Shift+O", false, { ctrlKey: true }, true],
    ["Cmd+Shift+O", true, { metaKey: true }, true],
    ["Cmd+Shift+O", false, { metaKey: true }, false],
    ["Ctrl+Shift+O", true, { ctrlKey: true }, false],
    ["Shift+O", false, {}, false],
    ["Ctrl+O", false, { ctrlKey: true, shiftKey: false }, false],
    ["Ctrl+Alt+Shift+O", false, { ctrlKey: true, altKey: true }, false],
    ["Ctrl+Shift+P", false, { ctrlKey: true, code: "KeyP" }, false]
  ];

  for (const [name, apple, modifiers, expected] of cases) {
    const platform = apple ? "an Apple platform" : "other platforms";
    test(`reads ${name} on ${platform} as ${expected ? "the" : "no"} window shortcut`, () => {
      assert.equal(isWindowShortcut(chord(modifiers), { apple }), expected);
    });
  }

  test("names the chord for the platform", () => {
    assert.equal(windowShortcutLabel({ apple: false }), "Ctrl+Shift+O");
    assert.equal(windowShortcutLabel({ apple: true }), "⇧⌘O");
  });
});

describe("forwardWindowShortcut", () => {
  test("toggles on the chord, cancels its default, and stops once released", () => {
    let toggles = 0;
    const release = forwardWindowShortcut(() => {
      toggles += 1;
    });
    const event = new KeyboardEvent("keydown", {
      code: "KeyO",
      ctrlKey: true,
      shiftKey: true,
      cancelable: true
    });

    window.dispatchEvent(event);
    release();
    window.dispatchEvent(new KeyboardEvent("keydown", {
      code: "KeyO",
      ctrlKey: true,
      shiftKey: true
    }));

    assert.equal(toggles, 1);
    assert.equal(event.defaultPrevented, true);
  });
});

describe("ShellChannel.toggleWindow", () => {
  test("posts the toggle as a shell command", () => {
    const posted: unknown[] = [];
    const channel = shellChannel({
      port: { postMessage: (message: unknown) => posted.push(message) }
    });

    channel.toggleWindow();

    assert.deepEqual(posted.map(parseFrameMessage), [
      { type: "jolly-toggle-window" }
    ]);
  });
});
