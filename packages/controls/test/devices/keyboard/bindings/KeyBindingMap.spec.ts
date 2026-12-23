// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  InvalidKeyChordError,
  KeyBindingMap,
  KeyBindings,
  KeyChordConflictError,
  type KeyBindingDefaults,
  type KeyBindingOverrides
} from "../../../../src/index.ts";
import {
  createKeyEvent,
  MOD,
  type KeyEventData
} from "../../../helpers/dom.ts";

// CONSTANTS
const kDefaults = {
  undo: "Mod+z",
  redo: ["Mod+y", "Mod+Shift+z"],
  remove: "Delete"
} as const satisfies KeyBindingDefaults<string>;

function createMap(
  overrides?: KeyBindingOverrides<keyof typeof kDefaults>
) {
  return new KeyBindingMap(kDefaults, overrides);
}

describe("Controls.KeyBindingMap", () => {
  test("an override replaces every default chord of its action, or unbinds it", () => {
    const map = createMap({ redo: "Mod+Shift+y", remove: [] });

    assert.deepEqual(
      map.actions.map((action) => [action, map.chordsBoundTo(action).map(String)]),
      [["undo", ["Mod+z"]], ["redo", ["Mod+Shift+y"]], ["remove", []]]
    );
  });

  test("rejects an invalid chord and a chord bound to two actions", () => {
    assert.throws(() => createMap({ undo: "mod+u" }), InvalidKeyChordError);
    assert.throws(
      () => createMap({ undo: "Mod+y" }),
      (error) => error instanceof KeyChordConflictError &&
        error.chord === "Mod+y" &&
        error.actions.join() === "undo,redo"
    );
  });

  test("overrides lists only what differs from the defaults, and rebuilds the map", () => {
    const overrides = { redo: ["Mod+y", "KeyU"], remove: [] };
    const map = createMap({ undo: "Mod+z", ...overrides });

    assert.deepEqual(createMap(map.overrides).overrides, overrides);
    assert.equal(JSON.stringify(map), JSON.stringify(overrides));
  });

  test("rebind() and restore() return new maps and leave the source alone", () => {
    const map = createMap({ remove: [] });
    const rebound = map.rebind("undo", "Mod+u");

    assert.deepEqual(rebound.overrides, { undo: ["Mod+u"], remove: [] });
    assert.deepEqual(rebound.restore("undo").overrides, { remove: [] });
    assert.deepEqual(rebound.restore().overrides, {});
    assert.deepEqual(map.overrides, { remove: [] });
  });

  test("format() labels every chord of an action", () => {
    assert.deepEqual(createMap().format("redo", { apple: false }), ["Ctrl+Y", "Ctrl+Shift+Z"]);
  });

  test("bind() routes each chord to its handler, if any, until released", () => {
    const bindings = new KeyBindings();
    const calls: string[] = [];
    function dispatch(init: KeyEventData) {
      return bindings.dispatch(createKeyEvent("keydown", init));
    }
    const release = createMap().bind(bindings, {
      undo: () => void calls.push("undo"),
      redo: () => void calls.push("redo")
    });

    assert.equal(dispatch({ code: "KeyY", key: "y", ...MOD }), true);
    assert.equal(dispatch({ code: "KeyZ", key: "z", ...MOD }), true);
    assert.equal(dispatch({ code: "Delete", key: "Delete" }), false);
    release();
    assert.equal(dispatch({ code: "KeyY", key: "y", ...MOD }), false);
    assert.deepEqual(calls, ["redo", "undo"]);
  });
});

describe("Controls.KeyBindingMap.parse", () => {
  test("drops each corrupt entry with its reason and keeps the others", () => {
    const { keyBindings, dropped } = KeyBindingMap.parse(kDefaults, JSON.stringify({
      undo: ["Mod+u"],
      redo: 42,
      jump: "j",
      remove: "Mod+u"
    }));

    assert.deepEqual(keyBindings.overrides, { undo: ["Mod+u"] });
    assert.equal(dropped.length, 3);
    assert.match(dropped[0], /"redo": not a string or a list of strings/);
    assert.match(dropped[1], /"jump": unknown action/);
    assert.match(dropped[2], /"remove": Key chord "Mod\+u" is bound to both/);
    assert.deepEqual(
      KeyBindingMap.parse(kDefaults, JSON.stringify({ undo: "mod+u" })).dropped,
      ["Dropped the stored keybinding \"undo\": Invalid key chord: \"mod+u\""]
    );
  });

  for (const json of ["{not json", "[]", "null", "1"]) {
    test(`drops the whole value when it is ${json}`, () => {
      const { keyBindings, dropped } = KeyBindingMap.parse(kDefaults, json);

      assert.deepEqual(keyBindings.overrides, {});
      assert.deepEqual(dropped, ["Dropped the stored keybindings: not a JSON object"]);
    });
  }
});
