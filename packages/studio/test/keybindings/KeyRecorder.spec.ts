// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { STUDIO_PREFERENCES } from "../../shared/preferences.ts";
import { BoundChord } from "../../src/keybindings/BoundChord.ts";
import { HeldKey } from "../../src/keybindings/HeldKey.ts";
import {
  KeyRecorder,
  type KeyRecording
} from "../../src/keybindings/KeyRecorder.ts";

function press(
  code: string,
  key: string,
  modifiers: KeyboardEventInit = {}
): KeyboardEvent {
  return new KeyboardEvent("keydown", {
    cancelable: true,
    code,
    key,
    ...modifiers
  });
}

function recorder(
  kind: KeyRecording["kind"]
) {
  const target = new EventTarget();
  const recorded: string[][] = [];
  const changes: Array<string | undefined> = [];
  const keys = new KeyRecorder({
    target,
    onChange: () => changes.push(keys.recording?.action),
    onRecorded: (_recording, bindings) => recorded.push([...bindings])
  });
  keys.start({
    scope: STUDIO_PREFERENCES,
    action: "forward",
    kind
  });

  return { keys, target, recorded, changes };
}

describe("BoundChord", () => {
  test("captures the printed letter, other keys by code, and Mod per platform", () => {
    for (const [event, apple, value] of [
      [press("KeyQ", "a"), false, "a"],
      [press("KeyZ", "Z", { ctrlKey: true, shiftKey: true }), false, "Mod+Shift+z"],
      [press("BracketLeft", "[", { altKey: true }), true, "Alt+BracketLeft"],
      [press("Delete", "Delete", { metaKey: true }), true, "Mod+Delete"],
      [press("Delete", "Delete", { metaKey: true }), false, "Delete"],
      [press("ShiftLeft", "Shift"), false, undefined],
      [press("Unidentified", "Dead"), false, undefined]
    ] as const) {
      assert.equal(BoundChord.capture(event, { apple })?.value, value);
    }
  });

  test("labels a chord for the platform", () => {
    assert.equal(BoundChord.parse("Mod+Shift+z", { apple: false })?.label, "Ctrl+Shift+Z");
    assert.equal(BoundChord.parse("Mod+Shift+z", { apple: true })?.label, "⇧⌘Z");
    assert.equal(BoundChord.parse("Shift+Mod+z"), null);
  });
});

describe("HeldKey", () => {
  test("captures a key position, both sides of a modifier, and no unnamed key", () => {
    assert.deepEqual(
      ["KeyW", "ControlRight", "Unidentified"].map((code) => HeldKey.capture({ code })?.codes),
      [["KeyW"], ["ControlLeft", "ControlRight"], undefined]
    );
  });
});

describe("KeyRecorder", () => {
  test("records the held key position and stops", () => {
    const { keys, target, recorded, changes } = recorder("key");
    const event = press("KeyW", "z");

    target.dispatchEvent(event);
    target.dispatchEvent(press("KeyQ", "a"));
    keys.stop();

    assert.deepEqual(recorded, [["KeyW"]]);
    assert.equal(event.defaultPrevented, true);
    assert.equal(keys.recording, null);
    assert.deepEqual(changes, ["forward", undefined]);
  });

  test("waits past a lone modifier for a shortcut", () => {
    const { target, recorded } = recorder("chord");

    target.dispatchEvent(press("ShiftLeft", "Shift", { shiftKey: true }));
    target.dispatchEvent(press("F5", "F5", { shiftKey: true }));

    assert.deepEqual(recorded, [["Shift+F5"]]);
  });

  test("cancels on Escape without recording", () => {
    const { keys, target, recorded } = recorder("key");

    target.dispatchEvent(press("Escape", "Escape"));
    target.dispatchEvent(press("KeyW", "w"));

    assert.deepEqual(recorded, []);
    assert.equal(keys.recording, null);
  });
});
