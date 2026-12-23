// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createInputFixture } from "../../helpers/input.ts";

describe("Controls.Gamepad axes", () => {
  test("reports each stick beyond the dead zone and zeroes one inside it", () => {
    const { input: { gamepad }, plug } = createInputFixture();
    const pad = plug();
    function values(...axes: Array<number | null>) {
      pad.axes = axes;
      gamepad.update();

      return [0, 1, 2, 3].map((axis) => gamepad.axisValue(0, axis));
    }

    assert.deepEqual(values(null, null), [0, 0, 0, 0]);
    assert.deepEqual(values(0.8, -0.1, 0.1, 0.1), [0.8, -0.1, 0, 0]);
    assert.deepEqual(values(0.1, 0.2, 0.25, 0), [0, 0, 0.25, 0]);
    values(0, 0, 0.25, 0.5);
    assert.equal(gamepad.axisValue(0, "RightStickX"), 0.25);
    assert.equal(gamepad.axisValue(0, "RightStickY"), 0.5);
  });

  test("a push past half publishes a directional press then release", () => {
    const { input: { gamepad }, plug } = createInputFixture();
    const pad = plug();
    const positive = { positive: true };
    pad.axes = [0.8, -0.6, 0.5, -0.5];
    gamepad.update();

    assert.equal(gamepad.wasAxisJustPressed(0, "LeftStickX", positive), true);
    assert.equal(gamepad.wasAxisJustPressed(0, 0), false);
    assert.equal(gamepad.wasAxisJustPressed(0, 1), true);
    assert.equal(gamepad.wasAxisJustPressed(0, 2, positive), false);
    assert.equal(gamepad.wasAxisJustPressed(0, 3), false);
    assert.equal(gamepad.wasActive, true);

    pad.axes = [0, 0, 0, 0];
    gamepad.update();

    assert.equal(gamepad.wasAxisJustReleased(0, 0, positive), true);
    assert.equal(gamepad.wasAxisJustReleased(0, 1), true);
    assert.equal(gamepad.wasAxisJustPressed(0, 0, positive), false);
  });
});

describe("Controls.Gamepad auto repeat", () => {
  function createHeldStick(
    t: TestContext,
    ...axes: number[]
  ) {
    t.mock.timers.enable({ apis: ["Date"], now: 1000 });
    const { input: { gamepad }, plug } = createInputFixture();
    const pad = plug();
    pad.axes = axes;
    gamepad.update();

    return {
      pad,
      repeatsAfter(
        elapsedMs: number,
        axis = 0,
        positive = true
      ) {
        t.mock.timers.tick(elapsedMs);
        gamepad.update();
        assert.equal(gamepad.wasAxisJustPressed(0, axis, { positive }), false);

        return gamepad.wasAxisJustPressed(0, axis, { positive, autoRepeat: true });
      }
    };
  }

  test("repeats a held direction after the delay, then at the rate", (t) => {
    const { repeatsAfter } = createHeldStick(t, 0.8, 0, 0, 0);

    assert.deepEqual([499, 1, 32, 1].map((elapsedMs) => repeatsAfter(elapsedMs)), [false, true, false, true]);
  });

  test("releasing the direction restarts the delay", (t) => {
    const { pad, repeatsAfter } = createHeldStick(t, 0.8, 0, 0, 0);
    pad.axes = [0, 0, 0, 0];
    repeatsAfter(400);
    pad.axes = [0, 0, 0, -0.8];
    repeatsAfter(0);

    assert.equal(repeatsAfter(499, 3, false), false);
    assert.equal(repeatsAfter(1, 3, false), true);
  });

  test("the first direction pressed in a poll owns the repeat", (t) => {
    const { repeatsAfter } = createHeldStick(t, 0.8, 0.6, 0, 0);

    assert.equal(repeatsAfter(500, 0), true);
    assert.equal(repeatsAfter(0, 1), false);
  });
});
