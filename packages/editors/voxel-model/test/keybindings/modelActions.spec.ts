// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  KeyBindings,
  isApplePlatform
} from "@jolly-pixel/controls";
import { followKeyBindings } from "@jolly-pixel/editor.host";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { VOXEL_MODEL_KEYBINDINGS } from "#src/preferences.ts";
import { historyShortcuts } from "#src/features/history/index.ts";
import { animationShortcuts } from "#src/features/animation/index.ts";
import {
  transformShortcuts,
  type TransformMode
} from "#src/features/transform/index.ts";
import { selectionShortcuts } from "#src/features/selection/index.ts";
import { viewShortcuts } from "#src/features/view/viewShortcuts.ts";
import { BlockSelectionStore } from "#src/state/index.ts";

// CONSTANTS
const kMod: KeyboardEventInit = isApplePlatform() ?
  { metaKey: true } :
  { ctrlKey: true };
const kChords: [call: string, chord: KeyboardEventInit][] = [
  ["undo", { code: "KeyZ", key: "z", ...kMod }],
  ["redo", { code: "KeyY", key: "y", ...kMod }],
  ["redo", { code: "KeyZ", key: "Z", shiftKey: true, ...kMod }],
  ["key arm", { code: "KeyK", key: "k" }],
  ["duplicate", { code: "KeyD", key: "d", ...kMod }],
  ["delete", { code: "Delete", key: "Delete" }],
  ["delete", { code: "Backspace", key: "Backspace" }],
  ["frame", { code: "KeyF", key: "f" }],
  ["snap", { code: "KeyG", key: "g" }],
  ["mode size", { code: "Digit3", key: "&" }],
  ["mode pivot", { code: "Digit4", key: "&" }],
  ["mode scale", { code: "Digit5", key: "&" }],
  ["mode angle", { code: "Digit2", key: "&" }],
  ["mode pos", { code: "Digit1", key: "&" }],
  ["look front", { code: "Numpad1", key: "1" }],
  ["look back", { code: "Numpad1", key: "1", ...kMod }],
  ["look right", { code: "Numpad3", key: "3" }],
  ["look left", { code: "Numpad3", key: "3", ...kMod }],
  ["look top", { code: "Numpad7", key: "7" }],
  ["look bottom", { code: "Numpad7", key: "7", ...kMod }],
  ["look threeQuarter", { code: "Numpad0", key: "0" }]
];

function setup() {
  const preferences = new Preferences();
  const keyboard = new KeyBindings();
  const calls: string[] = [];
  const selection = new BlockSelectionStore();
  selection.select("arm");

  function call(
    name: string
  ): boolean {
    return calls.push(name) > 0;
  }

  followKeyBindings(preferences, VOXEL_MODEL_KEYBINDINGS).bind(keyboard, {
    ...historyShortcuts({
      history: {
        undo: () => call("undo"),
        redo: () => call("redo")
      }
    }),
    ...animationShortcuts({
      selection,
      keyer: { keyBlock: (id) => call(`key ${id}`) }
    }),
    "edit.duplicate": () => void call("duplicate"),
    "edit.delete": () => void call("delete"),
    ...transformShortcuts({
      tool: {
        set mode(mode: TransformMode) {
          call(`mode ${mode}`);
        }
      },
      snapping: { toggle: () => void call("snap") }
    }),
    ...selectionShortcuts({ selection }),
    ...viewShortcuts({
      framing: {
        frameFocus: () => void call("frame"),
        lookFrom: (angle) => void call(`look ${angle}`)
      }
    })
  });

  return {
    preferences,
    calls,
    selection,
    press: (init: KeyboardEventInit) => keyboard.dispatch(
      new KeyboardEvent("keydown", { cancelable: true, ...init })
    )
  };
}

describe("voxel-model key bindings", () => {
  test("run each action on its default chords", () => {
    const { calls, press } = setup();

    for (const [call, chord] of kChords) {
      press(chord);
      assert.deepEqual(calls.splice(0), [call], `${chord.code} ${chord.key}`);
    }
  });

  test("Escape clears the selection, then passes the key on", () => {
    const { selection, press } = setup();

    assert.equal(press({ code: "Escape", key: "Escape" }), true);
    assert.equal(selection.selected, null);
    assert.equal(press({ code: "Escape", key: "Escape" }), false);
  });

  test("follow a rebind made in the Settings tab", () => {
    const { preferences, calls, press } = setup();

    preferences.receive("voxel-model-keybindings", { "animation.key": ["j"] });
    press({ code: "KeyK", key: "k" });
    press({ code: "KeyJ", key: "j" });

    assert.deepEqual(calls, ["key arm"]);
  });
});
