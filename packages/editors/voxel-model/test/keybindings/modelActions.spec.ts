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
import { createModelFixture } from "../fixtures/model.ts";

// CONSTANTS
const kMod: KeyboardEventInit = isApplePlatform() ?
  { metaKey: true } :
  { ctrlKey: true };

function setup() {
  const preferences = new Preferences();
  const keyboard = new KeyBindings();
  const calls: string[] = [];
  const { selection, addBlock } = createModelFixture();
  const arm = addBlock({ name: "Arm" }).uuid;
  selection.select(arm);
  const tool = { mode: "pos" as TransformMode };
  followKeyBindings(preferences, VOXEL_MODEL_KEYBINDINGS).bind(keyboard, {
    ...historyShortcuts({
      history: {
        undo: () => calls.push("undo") > 0,
        redo: () => calls.push("redo") > 0
      }
    }),
    ...animationShortcuts({
      selection,
      keyer: {
        keyBlock: (id) => calls.push(`key ${id}`) > 0
      }
    }),
    "edit.duplicate": () => {
      calls.push("duplicate");
    },
    "edit.delete": () => {
      calls.push("delete");
    },
    ...transformShortcuts({
      tool,
      snapping: {
        toggle: () => {
          calls.push("snap");
        }
      }
    }),
    ...selectionShortcuts({ selection }),
    ...viewShortcuts({
      framing: {
        frameFocus: () => {
          calls.push("frame");
        },
        lookFrom: (angle) => {
          calls.push(`look ${angle}`);
        }
      }
    })
  });

  function press(
    init: KeyboardEventInit
  ): boolean {
    return keyboard.dispatch(new KeyboardEvent("keydown", {
      cancelable: true,
      ...init
    }));
  }

  return { preferences, calls, selection, tool, press, arm };
}

describe("voxel-model key bindings", () => {
  test("undoes, redoes and keys the selected block on the default chords", () => {
    const { calls, press, arm } = setup();

    press({ code: "KeyZ", key: "z", ...kMod });
    press({ code: "KeyY", key: "y", ...kMod });
    press({ code: "KeyZ", key: "Z", shiftKey: true, ...kMod });
    press({ code: "KeyK", key: "k" });

    assert.deepEqual(calls, ["undo", "redo", "redo", `key ${arm}`]);
  });

  test("duplicates, deletes and frames on the default chords", () => {
    const { calls, press } = setup();

    press({ code: "KeyD", key: "d", ...kMod });
    press({ code: "Delete", key: "Delete" });
    press({ code: "Backspace", key: "Backspace" });
    press({ code: "KeyF", key: "f" });

    assert.deepEqual(calls, ["duplicate", "delete", "delete", "frame"]);
  });

  test("picks a transform mode with the digit row", () => {
    const { tool, press } = setup();
    const modes: TransformMode[] = [];

    for (const code of ["Digit3", "Digit4", "Digit5", "Digit2", "Digit1"]) {
      press({ code, key: "&" });
      modes.push(tool.mode);
    }

    assert.deepEqual(modes, ["size", "pivot", "scale", "angle", "pos"]);
  });

  test("looks from each camera angle with the numpad", () => {
    const { calls, press } = setup();

    press({ code: "Numpad1", key: "1" });
    press({ code: "Numpad1", key: "1", ...kMod });
    press({ code: "Numpad3", key: "3" });
    press({ code: "Numpad3", key: "3", ...kMod });
    press({ code: "Numpad7", key: "7" });
    press({ code: "Numpad7", key: "7", ...kMod });
    press({ code: "Numpad0", key: "0" });

    assert.deepEqual(calls, [
      "look front",
      "look back",
      "look right",
      "look left",
      "look top",
      "look bottom",
      "look threeQuarter"
    ]);
  });

  test("toggles snapping on G", () => {
    const { calls, press } = setup();

    press({ code: "KeyG", key: "g" });

    assert.deepEqual(calls, ["snap"]);
  });

  test("Escape clears the selection, then passes the key on", () => {
    const { selection, press } = setup();

    assert.equal(press({ code: "Escape", key: "Escape" }), true);
    assert.equal(selection.selected, null);
    assert.equal(press({ code: "Escape", key: "Escape" }), false);
  });

  test("follows a rebind made in the Settings tab", () => {
    const { preferences, calls, press, arm } = setup();

    preferences.receive("voxel-model-keybindings", {
      "animation.key": ["j"]
    });
    press({ code: "KeyK", key: "k" });
    press({ code: "KeyJ", key: "j" });

    assert.deepEqual(calls, [`key ${arm}`]);
  });
});
