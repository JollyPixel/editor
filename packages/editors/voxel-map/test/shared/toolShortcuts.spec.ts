// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import {
  bindToolExit,
  toolShortcuts
} from "../../src/shared/toolShortcuts.ts";
import { ToolStore } from "../../src/state/index.ts";
import { ShortcutSession } from "../helpers/shortcuts.ts";

describe("toolShortcuts", () => {
  it("picks a tool, cycles the select mode, and leaves for the brush on Escape", () => {
    const keyboard = new ShortcutSession();
    const tool = new ToolStore();
    keyboard.settings.bind(keyboard, toolShortcuts({ tool }));
    bindToolExit(keyboard, tool);

    for (const [code, handled, current, selectMode] of [
      ["Escape", false, "brush", "box"],
      ["KeyM", true, "select", "box"],
      ["KeyM", true, "select", "corners"],
      ["KeyM", true, "select", "connected"],
      ["KeyM", true, "select", "box"],
      ["KeyB", true, "brush", "box"],
      ["KeyM", true, "select", "box"],
      ["Escape", true, "brush", "box"]
    ] as const) {
      assert.equal(keyboard.press(code), handled, code);
      assert.deepEqual([tool.current, tool.selectMode], [current, selectMode]);
    }
  });
});
