// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Gamepad } from "../../../src/index.ts";
import * as mocks from "../../mocks/index.ts";
import { createInputFixture } from "../../helpers/input.ts";

// CONSTANTS
const kPressed = { pressed: true, value: 0.75 };

describe("Controls.Gamepad buttons", () => {
  test("a polled press and release publish once each", () => {
    const { input: { gamepad }, plug } = createInputFixture();
    const pad = plug();
    function state() {
      gamepad.update();

      return [
        gamepad.isButtonDown(0, "Home"),
        gamepad.wasButtonJustPressed(0, "Home"),
        gamepad.wasButtonJustReleased(0, 16),
        gamepad.wasActive,
        gamepad.buttonValue(0, 16)
      ];
    }

    assert.equal(gamepad.wasActive, false);
    assert.deepEqual(state(), [false, false, false, false, 0]);
    pad.buttons[16] = kPressed;
    assert.deepEqual(state(), [true, true, false, true, 0.75]);
    assert.deepEqual(state(), [true, false, false, true, 0.75]);
    pad.buttons[16] = { pressed: false, value: 0 };
    assert.deepEqual(state(), [false, false, true, true, 0]);
  });

  test("tracks each gamepad on its own, skipping missing buttons", () => {
    const { input: { gamepad }, plug } = createInputFixture();
    plug(0).buttons = [null, kPressed];
    plug(1).buttons[0] = kPressed;
    gamepad.update();

    assert.deepEqual([0, 1, 5].map((button) => gamepad.isButtonDown(0, button)), [false, true, false]);
    assert.deepEqual([0, 1, 5].map((button) => gamepad.isButtonDown(1, button)), [true, false, false]);
  });

  test("rejects a button, an axis or a gamepad out of range", () => {
    const { input: { gamepad } } = createInputFixture();

    for (const query of [
      () => gamepad.isButtonDown(0, 17),
      () => gamepad.isButtonDown(0, -1),
      () => gamepad.isButtonDown(0, 0.5),
      () => gamepad.isButtonDown(4 as 0, "A"),
      () => gamepad.axisValue(0, 4),
      () => gamepad.wasAxisJustPressed(0, -1)
    ]) {
      assert.throws(query, /Invalid gamepad info/);
    }
  });

  for (const gamepads of [[null], null]) {
    test(`a gamepad missing from ${JSON.stringify(gamepads)} drops its held buttons`, () => {
      const { input: { gamepad }, windowAdapter, plug } = createInputFixture();
      plug().buttons[0] = kPressed;
      gamepad.update();

      windowAdapter.navigator.pollGamepads = () => gamepads as any;
      gamepad.update();

      assert.equal(gamepad.isButtonDown(0, "A"), false);
      assert.equal(gamepad.wasActive, false);
    });
  }

  test("reset() clears held buttons, values, and pending edges", () => {
    const { input: { gamepad }, plug } = createInputFixture();
    plug().buttons[0] = kPressed;
    gamepad.sample();

    gamepad.reset();
    gamepad.publish("step");

    assert.equal(gamepad.isButtonDown(0, "A"), false);
    assert.equal(gamepad.wasButtonJustPressed(0, "A"), false);
    assert.equal(gamepad.buttonValue(0, "A"), 0);
    assert.equal(gamepad.wasActive, false);
  });
});

describe("Controls.Gamepad polling", () => {
  test("polls every frame only while a gamepad is present or connected", (t) => {
    const { input: { gamepad }, windowAdapter, plug } = createInputFixture();
    const poll = t.mock.method(windowAdapter.navigator, "pollGamepads");
    function pollsOver(frames: number) {
      poll.mock.resetCalls();
      for (let frame = 0; frame < frames; frame++) {
        gamepad.update();
      }

      return poll.mock.callCount();
    }

    assert.equal(pollsOver((Gamepad.IdlePollFrames + 1) * 2), 2);
    windowAdapter.dispatch("gamepadconnected", { gamepad: plug() });
    assert.equal(pollsOver(10), 10);
    windowAdapter.dispatch("gamepaddisconnected", { gamepad: mocks.Gamepad() });
    assert.equal(pollsOver(10), 10);
  });

  test("counts and emits connections until disconnected, never below zero", () => {
    const { input: { gamepad }, windowAdapter } = createInputFixture();
    const pad = mocks.Gamepad();
    const events: unknown[] = [];
    gamepad.on("connect", (source) => events.push(["connect", source]));
    gamepad.on("disconnect", (source) => events.push(["disconnect", source]));
    function countAfter(type: string) {
      windowAdapter.dispatch(type, { gamepad: pad });

      return gamepad.connectedGamepads;
    }

    assert.equal(countAfter("gamepaddisconnected"), 0);
    assert.equal(countAfter("gamepadconnected"), 1);
    assert.equal(countAfter("gamepaddisconnected"), 0);
    assert.deepEqual(events, [["disconnect", pad], ["connect", pad], ["disconnect", pad]]);

    gamepad.disconnect();
    assert.equal(countAfter("gamepadconnected"), 0);
  });

  test("picks up the vibration actuator of each polled gamepad", () => {
    const { input: { gamepad }, plug } = createInputFixture();
    plug(0).vibrationActuator = mocks.GamepadHapticActuator();
    plug(1);
    gamepad.update();

    assert.deepEqual(
      gamepad.vibration.map(({ canVibrate }) => canVibrate),
      [true, false, false, false]
    );
  });
});
