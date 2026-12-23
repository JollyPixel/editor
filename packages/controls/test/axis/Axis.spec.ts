// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Axis,
  ButtonAxisSource,
  GamepadAxisSource,
  InputCombination,
  type AxisOptions
} from "../../src/index.ts";
import { stubCondition } from "../combination/Combination.fixture.ts";
import { createInputFixture } from "../helpers/input.ts";

function stubSource(
  value: number
) {
  return {
    sample: () => value,
    reset: mock.fn()
  };
}

describe("Controls.Axis", () => {
  test("buttons() reads conditions, bare keys and dot-path actions as held halves", () => {
    const { input, keys } = createInputFixture();
    const axis = Axis.buttons(
      InputCombination.atLeastOne("KeyW.down", "ArrowUp.down"),
      "KeyS"
    );
    const positiveOnly = Axis.buttons("KeyS.down");
    function samples() {
      return [axis.sample(input), positiveOnly.sample(input)];
    }

    assert.deepEqual(samples(), [0, 0]);
    keys("+ArrowUp");
    assert.deepEqual(samples(), [1, 0]);
    keys("+KeyS");
    assert.deepEqual(samples(), [0, 1]);
    keys("-ArrowUp");
    assert.deepEqual(samples(), [-1, 1]);
  });

  test("clamps each source, keeps the largest magnitude, then applies invert and scale", () => {
    const { input } = createInputFixture();
    const cases: Array<[number[], AxisOptions, number]> = [
      [[0.2, -0.9, 0.5], {}, -0.9],
      [[1, -1], {}, 0],
      [[2], { scale: 3 }, 3],
      [[-2], { scale: 3 }, -3],
      [[2, 0], { scale: 3 }, 3],
      [[-2, 0], { scale: 3 }, -3],
      [[0.5], { invert: true, scale: 3 }, -1.5],
      [[0.5, 0], { invert: true, scale: 3 }, -1.5]
    ];

    for (const [values, options, expected] of cases) {
      assert.equal(
        new Axis(values.map(stubSource), options).sample(input),
        expected,
        `${values} with ${JSON.stringify(options)}`
      );
    }
  });

  test("or() returns a new axis with the same sources and options", () => {
    const { input } = createInputFixture();
    const axis = new Axis([stubSource(0.2)], { invert: true, scale: 2 });

    assert.equal(axis.or(stubSource(0.4)).sample(input), -0.8);
    assert.equal(axis.or(stubSource(0.1)).sample(input), -0.4);
    assert.equal(axis.sample(input), -0.4);
  });

  test("gamepadStick() and GamepadAxisSource read one stick axis and invert it once", () => {
    const { input, plug } = createInputFixture();
    plug().axes = [-0.5, 0.75, 0, 0];
    input.update();

    assert.equal(Axis.gamepadStick(0, "LeftStickX").sample(input), -0.5);
    assert.equal(Axis.gamepadStick(0, "LeftStickY", { invert: true }).sample(input), -0.75);
    assert.equal(new GamepadAxisSource(0, "LeftStickY", { invert: true }).sample(input), -0.75);
  });

  test("resetSources() resets every source and both button halves", () => {
    const source = stubSource(0);
    const halves = [stubCondition(false), stubCondition(false)];
    new Axis([source, new ButtonAxisSource(halves[0], halves[1])]).resetSources();

    assert.equal(source.reset.mock.callCount(), 1);
    assert.deepEqual(halves.map(({ resetCalls }) => resetCalls), [1, 1]);
  });
});
