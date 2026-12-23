// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createConnectedKeyboardFixture } from "./Keyboard.fixture.ts";

describe("Controls.Keyboard", () => {
  test("publishes press, auto-repeat, and release once each, by code and shorthand", () => {
    const { keyboard, press, release } = createConnectedKeyboardFixture();
    function states() {
      keyboard.update();

      return Object.entries({
        down: keyboard.isDown("A") && keyboard.isDown("KeyA") && keyboard.isDown("ANY"),
        downBefore: keyboard.wasDownLastUpdate("A"),
        pressed: keyboard.wasJustPressed("A"),
        repeated: keyboard.wasJustAutoRepeated("A"),
        released: keyboard.wasJustReleased("A"),
        active: keyboard.wasActive
      }).filter(([, value]) => value).map(([name]) => name);
    }

    assert.deepEqual(states(), []);
    assert.equal(keyboard.isDown("NONE"), true);
    press({ code: "KeyA" });
    assert.deepEqual(states(), ["down", "pressed", "active"]);
    assert.equal(keyboard.isDown("KeyB"), false);
    press({ code: "KeyA" });
    assert.deepEqual(states(), ["down", "downBefore", "repeated", "active"]);
    release("KeyA");
    assert.deepEqual(states(), ["downBefore", "released", "active"]);
    release("KeyA");
    assert.deepEqual(states(), []);
  });

  test("emits down, up and press beside the event of each code", () => {
    const { keyboard, dispatch } = createConnectedKeyboardFixture();
    const events: unknown[] = [];
    for (const type of ["down", "KeyA", "press", "up"] as const) {
      keyboard.on(type, (event) => events.push([type, event]));
    }

    const down = dispatch("keydown", { code: "KeyA" });
    const press = dispatch("keypress", { key: "a" });
    const up = dispatch("keyup", { code: "KeyA" });

    assert.deepEqual(events, [["down", down], ["KeyA", down], ["press", press], ["up", up]]);
  });

  test("printable characters reach the frame and the next step once each", () => {
    const { keyboard, dispatch } = createConnectedKeyboardFixture();
    for (const key of ["a", " ", "\r", "Enter"]) {
      dispatch("keypress", { key });
    }

    keyboard.sample();
    keyboard.publish("frame");
    assert.equal(keyboard.char, "a ");
    keyboard.update();
    assert.equal(keyboard.char, "a ");
    keyboard.publish("frame");
    assert.equal(keyboard.char, "");
  });

  test("reset() drops keys and characters, disconnect() ignores new ones", () => {
    const { keyboard, dispatch } = createConnectedKeyboardFixture();
    const events: string[] = [];
    function type() {
      dispatch("keydown", { code: "Space" });
      dispatch("keypress", { key: "a" });
      dispatch("keyup", { code: "KeyB" });
      keyboard.sample();
    }

    type();
    keyboard.reset();
    keyboard.disconnect();
    keyboard.on("press", () => events.push("press"));
    keyboard.on("up", () => events.push("up"));
    keyboard.publish("step");
    assert.equal(keyboard.wasJustPressed("Space"), false);
    assert.equal(keyboard.char, "");

    type();
    assert.equal(keyboard.isDown("ANY"), false);
    assert.deepEqual(events, []);
  });

  test("prevents control keys and Alt combos, except Tab and Escape, unless disabled", () => {
    const { keyboard, press } = createConnectedKeyboardFixture();
    const permissive = createConnectedKeyboardFixture({ preventControlKeys: false });
    const cases = [
      [{ code: "F5" }, true],
      [{ code: "ArrowUp" }, true],
      [{ code: "KeyF", altKey: true }, true],
      [{ code: "KeyF" }, false],
      [{ code: "Tab" }, false],
      [{ code: "Escape" }, false]
    ] as const;

    for (const [eventData, prevented] of cases) {
      assert.equal(press(eventData), prevented, eventData.code);
      assert.equal(permissive.press(eventData), false, eventData.code);
      assert.equal(keyboard.isDown(eventData.code), true);
    }
  });
});
