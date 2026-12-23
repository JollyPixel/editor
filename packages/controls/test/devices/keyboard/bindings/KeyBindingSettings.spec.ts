// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  InvalidKeyChordError,
  KeyBindings,
  KeyBindingSettings,
  KeyChordConflictError
} from "../../../../src/index.ts";
import {
  createKeyEvent,
  MOD
} from "../../../helpers/dom.ts";

function createSettings(
  overrides?: unknown
) {
  const dropped: string[] = [];
  const settings = new KeyBindingSettings({
    defaults: {
      undo: "Mod+z",
      redo: ["Mod+y", "Mod+Shift+z"],
      copy: "Mod+c"
    },
    overrides,
    onDropped: (message) => dropped.push(message)
  });
  const changes: unknown[] = [];
  settings.on("change", (keyBindings) => changes.push(keyBindings.overrides));

  return {
    settings,
    dropped,
    changes
  };
}

describe("Controls.KeyBindingSettings", () => {
  test("starts from the overrides and reports each dropped entry", () => {
    const { settings, dropped } = createSettings({ undo: ["Mod+u"], jump: "j" });

    assert.deepEqual(dropped, ["Dropped the stored keybinding \"jump\": unknown action"]);
    assert.deepEqual(settings.chordsBoundTo("undo"), ["Mod+u"]);
    assert.deepEqual(createSettings().dropped, []);
  });

  test("a rejected assign leaves the bindings unchanged and emits nothing", () => {
    const { settings, changes } = createSettings();
    const { keyBindings } = settings;

    assert.throws(() => settings.assign("copy", ["Mod+z"]), KeyChordConflictError);
    assert.throws(() => settings.assign("copy", ["ctrl+c"]), InvalidKeyChordError);

    assert.equal(settings.keyBindings, keyBindings);
    assert.deepEqual(changes, []);
  });

  test("assign() and reset() emit the new map", () => {
    const { settings, changes } = createSettings({ undo: ["Mod+u"] });

    settings.assign("copy", ["Mod+j"]);
    settings.reset("undo");
    settings.reset();

    assert.deepEqual(changes, [
      { undo: ["Mod+u"], copy: ["Mod+j"] },
      { copy: ["Mod+j"] },
      {}
    ]);
    assert.deepEqual(settings.keyBindings.overrides, {});
  });

  test("load() emits one change for a swap and none for the current bindings", () => {
    const { settings, changes } = createSettings();
    const swapped = { undo: ["Mod+c"], copy: ["Mod+z"] };

    settings.load({ redo: ["Mod+y", "Mod+Shift+z"] });
    assert.deepEqual(changes, []);
    settings.load(swapped);
    settings.load(swapped);
    assert.deepEqual(changes, [swapped]);
  });

  test("bind() routes the current chords and follows changes until released", () => {
    const { settings } = createSettings({ undo: ["Mod+u"] });
    const bindings = new KeyBindings();
    function dispatch(letter: string) {
      return bindings.dispatch(
        createKeyEvent("keydown", { code: `Key${letter.toUpperCase()}`, key: letter, ...MOD })
      );
    }
    const release = settings.bind(bindings, { undo: () => undefined });

    assert.deepEqual(["u", "j"].map(dispatch), [true, false]);
    settings.assign("undo", ["Mod+j"]);
    assert.deepEqual(["u", "j"].map(dispatch), [false, true]);
    release();
    settings.assign("undo", ["Mod+u"]);
    assert.deepEqual(["u", "j"].map(dispatch), [false, false]);
  });
});
