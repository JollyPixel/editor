// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import * as mocks from "./mocks/index.ts";
import { createInputFixture } from "./helpers/input.ts";

// CONSTANTS
const kPressed = { pressed: true, value: 1 };

describe("Controls.Input", () => {
  test("update() publishes the edges of every device", () => {
    const { input, canvas, keys, plug } = createInputFixture();
    keys("+KeyA");
    canvas.dispatchMouseEvent("mousedown", { button: 2 });
    canvas.dispatchTouchEvent("touchstart", [mocks.createTouch(9, 30, 40)]);
    plug().buttons[0] = kPressed;

    input.update();

    assert.equal(input.keyboard.wasJustPressed("KeyA"), true);
    assert.equal(input.mouse.wasJustPressed("right"), true);
    assert.equal(input.mouse.wasJustPressed("left"), true);
    assert.deepEqual(input.mouse.position, { x: 30, y: 40 });
    assert.equal(input.touchpad.wasStarted("primary"), true);
    assert.equal(input.gamepad.wasButtonJustPressed(0, "A"), true);
    assert.equal(input.wasActive, true);

    input.publish("step");
    assert.equal(input.keyboard.wasJustPressed("KeyA"), false);
    input.publish("frame");
    assert.equal(input.keyboard.wasJustPressed("KeyA"), true);
  });

  test("the preference follows the last active device and emits its changes", () => {
    const { input, canvas, windowAdapter, keys, plug } = createInputFixture();
    const preferences: string[] = [];
    input.on("devicePreferenceChange", (preference) => preferences.push(preference));
    assert.equal(input.devicePreference, "default");

    for (const activate of [
      () => keys("+KeyA"),
      () => canvas.dispatchMouseEvent("mousedown"),
      () => canvas.dispatchTouchEvent("touchstart", [mocks.createTouch(0, 0, 0)])
    ]) {
      windowAdapter.dispatch("blur", {});
      const pad = plug();
      pad.buttons[0] = kPressed;
      input.update();
      input.update();
      assert.equal(input.devicePreference, "gamepad");

      pad.buttons[0] = null;
      windowAdapter.dispatch("blur", {});
      assert.equal(input.wasActive, false);
      activate();
      input.update();
      assert.equal(input.devicePreference, "default");
    }

    assert.deepEqual(preferences, Array.from({ length: 3 }, () => ["gamepad", "default"]).flat());
  });

  test("listens to the canvas, the keyboard and the window until disconnected", (t) => {
    const { input, canvas, windowAdapter, keys } = createInputFixture();
    const preventDefault = t.mock.fn();
    function interact() {
      keys("+KeyA");
      canvas.dispatchMouseEvent("mousedown");
      windowAdapter.dispatch("contextmenu", { preventDefault });
      input.update();
    }
    input.screen.enter();

    interact();
    assert.equal(canvas.requestFullscreen.mock.callCount(), 1);
    assert.equal(preventDefault.mock.callCount(), 1);

    windowAdapter.dispatch("blur", {});
    assert.equal(input.keyboard.isDown("KeyA"), false);
    keys("+KeyB");
    input.disconnect();
    windowAdapter.dispatch("blur", {});
    assert.equal(input.keyboard.isDown("KeyB"), true);

    input.keyboard.reset();
    interact();
    assert.equal(input.wasActive, false);
    assert.equal(canvas.requestFullscreen.mock.callCount(), 1);
    assert.equal(preventDefault.mock.callCount(), 1);
  });

  test("emits exit once when the page unloads, only if enabled", () => {
    assert.equal(createInputFixture().windowAdapter.onbeforeunload, null);

    const { input, windowAdapter } = createInputFixture({ enableOnExit: true });
    let exits = 0;
    input.on("exit", () => exits++);
    windowAdapter.onbeforeunload?.();
    windowAdapter.onbeforeunload?.();

    assert.equal(exits, 1);
    assert.equal(input.exited, true);
  });

  test("vibrate() delegates to the window adapter's navigator", (t) => {
    const { input, windowAdapter } = createInputFixture();
    const vibrate = t.mock.method(windowAdapter.navigator, "vibrate");

    input.vibrate([100, 50, 100]);

    assert.deepEqual(vibrate.mock.calls[0].arguments, [[100, 50, 100]]);
  });
});
