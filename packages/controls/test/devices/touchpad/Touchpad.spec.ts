// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Touchpad } from "../../../src/index.ts";
import { createTouch } from "../../mocks/index.ts";
import { createInputFixture } from "../../helpers/input.ts";

describe("Controls.Touchpad", () => {
  for (const end of ["touchend", "touchcancel"] as const) {
    test(`a touch from start to ${end} publishes each edge once`, () => {
      const { input: { touchpad }, canvas } = createInputFixture();
      assert.equal(touchpad.wasActive, false);

      canvas.dispatchTouchEvent("touchstart", [createTouch(0, 100, 150)]);
      touchpad.update();
      assert.equal(touchpad.wasActive, true);
      assert.equal(touchpad.isDown("primary"), true);
      assert.equal(touchpad.wasStarted("primary"), true);

      canvas.dispatchTouchEvent("touchmove", [createTouch(0, 120, 160)]);
      touchpad.update();
      assert.deepEqual(touchpad.touchState("primary"), {
        isDown: true,
        wasStarted: false,
        wasEnded: false,
        position: { x: 120, y: 160 }
      });

      canvas.dispatchTouchEvent(end, [createTouch(0, 120, 160)]);
      touchpad.update();
      assert.equal(touchpad.isDown("primary"), false);
      assert.equal(touchpad.wasEnded("primary"), true);
    });
  }

  test("touches take the lowest free slot whatever their identifier", () => {
    const { input: { touchpad }, canvas } = createInputFixture();
    const first = createTouch(4096, 10, 10);
    canvas.dispatchTouchEvent("touchstart", [first, createTouch(4097, 20, 20)]);
    canvas.dispatchTouchEvent("touchend", [first]);
    canvas.dispatchTouchEvent("touchstart", [createTouch(4098, 30, 30)]);

    assert.equal(touchpad.isDown("primary"), true);
    assert.equal(touchpad.isDown("secondary"), true);
    assert.deepEqual(touchpad.touchState(0).position, { x: 30, y: 30 });
    assert.deepEqual(touchpad.touchState(1).position, { x: 20, y: 20 });

    canvas.dispatchTouchEvent("touchstart", [first]);
    assert.deepEqual(touchpad.touchState(0).position, { x: 30, y: 30 });
    assert.deepEqual(touchpad.touchState(2).position, { x: 10, y: 10 });
  });

  test("ignores touches beyond MaxTouches, and rejects their slot", () => {
    const { input: { touchpad }, canvas } = createInputFixture();
    const touches = Array.from(
      { length: Touchpad.MaxTouches + 1 },
      (_, index) => createTouch(index, index, index)
    );
    const events: string[] = [];
    touchpad.on("move", () => events.push("move"));
    touchpad.on("end", () => events.push("end"));

    canvas.dispatchTouchEvent("touchstart", touches);
    canvas.dispatchTouchEvent("touchmove", touches.slice(-1));
    canvas.dispatchTouchEvent("touchend", touches.slice(-1));

    assert.deepEqual(events, []);
    assert.equal(touchpad.isDown(Touchpad.MaxTouches - 1), true);
    assert.throws(() => touchpad.isDown(Touchpad.MaxTouches), /Touch index 10 is out of bounds/);
    assert.throws(() => touchpad.touchState(-1), /Touch index -1 is out of bounds/);
  });

  test("emits start, move, and end with the canvas-relative position", () => {
    const { input: { touchpad }, canvas } = createInputFixture();
    canvas.rect = { left: 50, top: 25 };
    const events: unknown[] = [];
    touchpad.on("start", (_, position) => events.push(["start", { ...position }]));
    touchpad.on("move", (_, position) => events.push(["move", { ...position }]));
    touchpad.on("end", (touch) => events.push(["end", touch.identifier]));

    canvas.dispatchTouchEvent("touchstart", [createTouch(7, 150, 125)]);
    canvas.dispatchTouchEvent("touchmove", [createTouch(7, 160, 135)]);
    canvas.dispatchTouchEvent("touchend", [createTouch(7, 160, 135)]);

    assert.deepEqual(events, [
      ["start", { x: 100, y: 100 }],
      ["move", { x: 110, y: 110 }],
      ["end", 7]
    ]);
    assert.deepEqual(touchpad.viewportPosition(0), { x: (110 / 400) - 1, y: 1 - (110 / 300) });
  });

  test("reset() releases every touch without an end", () => {
    const { input: { touchpad }, canvas } = createInputFixture();
    touchpad.on("end", () => assert.fail("ended after a reset"));
    canvas.dispatchTouchEvent("touchstart", [createTouch(0, 10, 10)]);
    touchpad.update();
    touchpad.reset();
    canvas.dispatchTouchEvent("touchend", [createTouch(0, 10, 10)]);
    touchpad.update();

    assert.deepEqual(touchpad.touchState(0), {
      isDown: false,
      wasStarted: false,
      wasEnded: false,
      position: { x: 0, y: 0 }
    });
  });

  for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) {
    test(`handles ${type} and prevents its default until disconnected`, () => {
      const { input: { mouse, touchpad }, canvas } = createInputFixture();
      mouse.disconnect();
      const events: string[] = [];
      for (const name of ["start", "move", "end"] as const) {
        touchpad.on(name, () => events.push(name));
      }
      function dispatch() {
        const { preventDefault } = canvas.dispatchTouchEvent(type, [createTouch(0, 10, 10)]);

        return [preventDefault.mock.callCount(), events.splice(0).length];
      }

      canvas.dispatchTouchEvent("touchstart", [createTouch(0, 10, 10)]);
      events.length = 0;
      assert.deepEqual(dispatch(), [1, 1]);

      canvas.dispatchTouchEvent("touchstart", [createTouch(0, 10, 10)]);
      events.length = 0;
      touchpad.disconnect();
      assert.deepEqual(dispatch(), [0, 0]);
      assert.equal(touchpad.isDown("primary"), true);
    });
  }

  test("counts the fingers on the canvas", () => {
    const { input: { touchpad }, canvas } = createInputFixture();
    function gestures() {
      return [
        touchpad.isOneFingerGesture,
        touchpad.isTwoFingerGesture,
        touchpad.isThreeFingerGesture
      ];
    }

    assert.deepEqual(gestures(), [false, false, false]);
    canvas.dispatchTouchEvent("touchstart", [createTouch(0, 0, 0)]);
    assert.deepEqual(gestures(), [true, false, false]);
    canvas.dispatchTouchEvent("touchstart", [createTouch(0, 0, 0)]);
    assert.deepEqual(gestures(), [true, false, false]);
    canvas.dispatchTouchEvent("touchstart", [createTouch(1, 0, 0)]);
    assert.deepEqual(gestures(), [true, true, false]);
    canvas.dispatchTouchEvent("touchstart", [createTouch(2, 0, 0)]);
    assert.deepEqual(gestures(), [true, true, true]);
  });
});
