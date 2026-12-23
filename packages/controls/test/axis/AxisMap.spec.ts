// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Axis,
  AxisMap,
  UnknownAxisError
} from "../../src/index.ts";
import { createInputFixture } from "../helpers/input.ts";

function createAxisMap() {
  return new AxisMap({
    right: Axis.buttons("KeyD", "KeyA"),
    up: Axis.buttons("Space", "ShiftLeft"),
    forward: Axis.buttons("KeyW", "KeyS")
  });
}

describe("Controls.AxisMap", () => {
  test("update() samples every axis and caches the values until the next one", () => {
    const { input, keys } = createInputFixture();
    const axes = createAxisMap();
    function values() {
      return Array.from(axes.names, (name) => [name, axes.value(name)]);
    }

    assert.deepEqual(values(), [["right", 0], ["up", 0], ["forward", 0]]);

    keys("+KeyW +KeyA");
    axes.update(input);
    keys("-KeyW");
    assert.deepEqual(values(), [["right", -1], ["up", 0], ["forward", 1]]);

    axes.update(input);
    assert.equal(axes.value("forward"), 0);
    axes.reset();
    assert.deepEqual(values(), [["right", 0], ["up", 0], ["forward", 0]]);
    assert.throws(() => axes.value("back" as "up"), UnknownAxisError);
  });

  test("a disabled map holds every axis at 0 until enabled again", () => {
    const { input, keys } = createInputFixture();
    const axes = createAxisMap();
    keys("+KeyW");
    axes.update(input);

    axes.enabled = false;
    for (let count = 0; count < 2; count++) {
      axes.update(input);
      assert.equal(axes.value("forward"), 0);
    }

    axes.reset();
    axes.enabled = true;
    axes.update(input);
    assert.equal(axes.value("forward"), 1);
  });

  test("reset() resets the sources of every axis", (t) => {
    const axes = { x: Axis.buttons("KeyD"), y: Axis.buttons("KeyW") };
    const resets = Object.values(axes).map((axis) => t.mock.method(axis, "resetSources"));

    new AxisMap(axes).reset();

    assert.deepEqual(resets.map(({ mock }) => mock.callCount()), [1, 1]);
  });

  test("vector2() and vector3() write into the target and return it", () => {
    const { input, keys } = createInputFixture();
    const axes = createAxisMap();
    keys("+KeyD +ShiftLeft +KeyS");
    axes.update(input);

    const target2 = { x: 0, y: 0 };
    const target3 = { x: 0, y: 0, z: 0 };
    assert.equal(axes.vector2("right", "up", target2), target2);
    assert.equal(axes.vector3("right", "up", "forward", target3), target3);
    assert.deepEqual([target2, target3], [{ x: 1, y: -1 }, { x: 1, y: -1, z: -1 }]);
  });
});
