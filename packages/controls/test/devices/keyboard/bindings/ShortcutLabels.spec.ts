// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  KeyBindingSettings,
  KeyboardLayoutStore,
  ShortcutLabels
} from "../../../../src/index.ts";
import { stubKeyboardLayout } from "../../../helpers/globals.ts";

function createShortcuts() {
  const layout = new KeyboardLayoutStore();
  const settings = new KeyBindingSettings({
    defaults: {
      copy: "c",
      paste: ["v", "Shift+Insert"],
      forward: "KeyW",
      pick: []
    }
  });

  return {
    layout,
    settings,
    shortcuts: new ShortcutLabels(layout, settings)
  };
}

describe("Controls.ShortcutLabels", () => {
  test("label() appends the first chord of each bound action", () => {
    const { settings, shortcuts } = createShortcuts();

    assert.equal(shortcuts.label("Edit", "copy", "pick", "paste"), "Edit (C / V)");
    assert.equal(shortcuts.label("Pick", "pick"), "Pick");
    assert.equal(shortcuts.format("pick"), null);

    settings.assign("copy", ["x"]);
    assert.equal(shortcuts.label("Copy", "copy"), "Copy (X)");
  });

  test("follows the layout, and notifies on each change until released", async(t) => {
    const { layout, settings, shortcuts } = createShortcuts();
    let changes = 0;
    const stop = shortcuts.subscribe(() => changes++);
    stubKeyboardLayout(t, [["KeyW", "z"]]);

    assert.equal(shortcuts.format("forward"), "W");
    await layout.refresh();
    assert.equal(shortcuts.format("forward"), "Z");
    settings.assign("copy", ["x"]);
    assert.equal(changes, 2);

    stop();
    settings.reset();
    stubKeyboardLayout(t, []);
    await layout.refresh();
    assert.equal(changes, 2);
  });
});
