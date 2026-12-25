// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Third-party Dependencies
import type { KeyCode } from "@jolly-pixel/controls";

// Import Internal Dependencies
import { historyShortcuts } from "../../src/shared/historyShortcuts.ts";
import {
  MOD,
  ShortcutSession
} from "../helpers/shortcuts.ts";

// CONSTANTS
const kOtherMod: KeyboardEventInit = MOD.metaKey ?
  { ctrlKey: true } :
  { metaKey: true };

describe("historyShortcuts", () => {
  it("undoes and redoes on the platform chords, following the printed key, until released", () => {
    const keyboard = new ShortcutSession();
    const calls: string[] = [];
    const release = keyboard.settings.bind(keyboard, historyShortcuts({
      history: {
        undo: () => calls.push("undo") > 0,
        redo: () => calls.push("redo") > 0
      }
    }));
    const cases: [KeyCode, KeyboardEventInit, string[]][] = [
      ["KeyZ", MOD, ["undo"]],
      ["KeyW", { key: "z", ...MOD }, ["undo"]],
      ["KeyZ", { key: "w", ...MOD }, []],
      ["KeyZ", { key: "Z", shiftKey: true, ...MOD }, ["redo"]],
      ["KeyY", MOD, ["redo"]],
      ["KeyZ", kOtherMod, []],
      ["KeyZ", {}, []],
      ["KeyY", {}, []],
      ["KeyZ", { altKey: true, ...MOD }, []]
    ];

    for (const [code, init, expected] of cases) {
      const title = `${code} ${JSON.stringify(init)}`;

      assert.equal(keyboard.press(code, init), expected.length > 0, title);
      assert.deepEqual(calls.splice(0), expected, title);
    }

    release();
    keyboard.press("KeyZ", MOD);
    keyboard.press("KeyY", MOD);
    assert.deepEqual(calls, []);
  });
});
