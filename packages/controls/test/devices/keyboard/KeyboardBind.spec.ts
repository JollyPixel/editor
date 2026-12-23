// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  KeyChord,
  type KeyBindingChords,
  type KeyBindingOptions
} from "../../../src/index.ts";
import {
  MOD,
  type KeyEventData
} from "../../helpers/dom.ts";
import { createConnectedKeyboardFixture } from "./Keyboard.fixture.ts";

function createBindFixture() {
  const fixture = createConnectedKeyboardFixture();
  const calls: string[] = [];

  return {
    ...fixture,
    calls,
    bind(
      chords: KeyBindingChords,
      name: string,
      options: KeyBindingOptions & { handled?: boolean; } = {}
    ) {
      const { handled, ...bindingOptions } = options;

      return fixture.keyboard.bind(chords, () => {
        calls.push(name);

        return handled;
      }, bindingOptions);
    }
  };
}

describe("Controls.Keyboard bind", () => {
  test("runs the handler for any listed chord and prevents the default", () => {
    const { bind, calls, press } = createBindFixture();
    bind(["Mod+KeyY", KeyChord.parse("Mod+Shift+KeyZ")], "redo");
    bind(new KeyChord({ code: "KeyQ" }), "pick");

    assert.equal(press({ code: "KeyY", ...MOD }), true);
    assert.equal(press({ code: "KeyZ", shiftKey: true, ...MOD }), true);
    assert.equal(press({ code: "KeyQ" }), true);
    assert.equal(press({ code: "KeyZ", ...MOD }), false);
    assert.equal(press({ code: "KeyY" }), false);
    assert.deepEqual(calls, ["redo", "redo", "pick"]);
  });

  test("a letter chord runs on the key that prints the letter", () => {
    const { bind, calls, press } = createBindFixture();
    const release = bind("Mod+z", "undo");

    assert.equal(press({ code: "KeyW", key: "z", ...MOD }), true);
    assert.equal(press({ code: "KeyZ", key: "w", ...MOD }), false);
    release();
    assert.equal(press({ code: "KeyW", key: "z", ...MOD }), false);
    assert.deepEqual(calls, ["undo"]);
  });

  test("ignores auto-repeat unless the binding opts in", () => {
    const { bind, calls, press } = createBindFixture();
    bind("KeyG", "ghost");
    bind("BracketLeft", "shrink", { repeat: true });

    press({ code: "KeyG", repeat: true });
    press({ code: "BracketLeft", repeat: true });

    assert.deepEqual(calls, ["shrink"]);
  });

  test("code and letter bindings run by priority until one handles the key", () => {
    const { bind, calls, press } = createBindFixture();
    bind("KeyW", "code");
    bind("z", "late letter");
    bind("z", "declined letter", { priority: 1, handled: false });

    assert.equal(press({ code: "KeyW", key: "z" }), true);
    assert.deepEqual(calls, ["declined letter", "code"]);
  });

  test("a declined key keeps its default and is held", () => {
    const { keyboard, bind, press } = createBindFixture();
    bind("KeyK", "declined", { handled: false });

    assert.equal(press({ code: "KeyK" }), false);
    assert.equal(keyboard.isDown("KeyK"), true);
  });

  test("a binding reached by code and by letter runs once", () => {
    const { bind, calls, press } = createBindFixture();
    bind(["z", "KeyZ"], "declined", { handled: false });

    press({ code: "KeyZ", key: "z" });

    assert.deepEqual(calls, ["declined"]);
  });

  test("the returned disposer removes only its binding", () => {
    const { bind, calls, press } = createBindFixture();
    const release = bind("KeyR", "first", { priority: 1 });
    bind("KeyR", "second");

    release();
    release();
    press({ code: "KeyR" });

    assert.deepEqual(calls, ["second"]);
  });

  test("a key that runs a binding is not held until its keyup", () => {
    const { keyboard, bind, press, release } = createBindFixture();
    bind("Mod+z", "undo");
    function heldAfter(eventData: KeyEventData) {
      press({ code: "KeyW", key: "z", ...eventData });

      return keyboard.isDown("KeyW");
    }

    assert.equal(heldAfter(MOD), false);
    assert.equal(heldAfter({ repeat: true, ...MOD }), false);
    release("KeyW");
    assert.equal(heldAfter({}), true);
  });
});
