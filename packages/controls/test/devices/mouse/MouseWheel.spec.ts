// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Mouse,
  type LegacyWheelEvent,
  type ScrollSource
} from "../../../src/index.ts";
import {
  createConnectedMouseFixture,
  type WheelEventData
} from "./Mouse.fixture.ts";
import { mockPlatform } from "../../helpers/globals.ts";

describe("Controls.Mouse wheel", () => {
  const cases: Array<[string, number[], scroll: [up: boolean, down: boolean, y: number]]> = [
    ["a notch up", [120], [true, false, 1]],
    ["a notch down", [-120], [false, true, -1]],
    ["several notches", [120, 120, 120], [true, false, 3]],
    ["opposite notches", [120, -120], [false, false, 0]]
  ];
  for (const [name, deltas, expected] of cases) {
    test(`publishes ${name} for one update`, () => {
      const { mouse, canvas } = createConnectedMouseFixture();
      let events = 0;
      mouse.on("wheel", () => events++);
      for (const wheelDeltaY of deltas) {
        canvas.dispatchWheelEvent({ wheelDeltaY });
      }
      mouse.update();
      const [up, down, y] = expected;

      assert.equal(events, deltas.length);
      assert.deepEqual([mouse.scrollUp, mouse.scrollDown, mouse.scroll.y], expected);
      assert.equal(mouse.isDown("ANY"), up || down);
      assert.equal(mouse.isScrolling(), y !== 0);

      mouse.update();
      assert.deepEqual([mouse.scrollUp, mouse.scrollDown, mouse.scroll.y], [false, false, 0]);
      assert.equal(mouse.isScrolling(), false);
    });
  }

  test("scrollTo() writes both axes into the target and returns it", () => {
    const { mouse, canvas } = createConnectedMouseFixture();
    canvas.dispatchWheelEvent({ wheelDeltaX: -120 });
    mouse.update();
    const out = { x: 0, y: 0 };

    assert.equal(mouse.scrollTo(out), out);
    assert.deepEqual(out, { x: 1, y: 0 });
    assert.equal(mouse.isScrolling(), true);
  });

  test("a frame sums the motion, notches and source of every step it spans", () => {
    const { mouse, canvas } = createConnectedMouseFixture();
    for (const clientX of [20, 50]) {
      canvas.dispatchMouseEvent("mousemove", { clientX });
      canvas.dispatchWheelEvent({ wheelDeltaY: 60 });
      mouse.update();
    }
    mouse.update();
    assert.equal(mouse.scrollSource, null);

    mouse.publish("frame");
    assert.deepEqual(mouse.delta, { x: 50, y: 0 });
    assert.equal(mouse.scroll.y, 1);
    assert.equal(mouse.scrollSource, "touchpad");
  });

  test("up and down sampled before one step agree across every query", () => {
    const { mouse, canvas } = createConnectedMouseFixture();
    canvas.dispatchWheelEvent({ wheelDeltaY: 120 });
    mouse.sample();
    canvas.dispatchWheelEvent({ wheelDeltaY: -120 });
    mouse.sample();
    mouse.publish("step");

    assert.deepEqual([
      mouse.scrollUp,
      mouse.isDown("scrollUp"),
      mouse.wasJustPressed("scrollUp"),
      mouse.scrollDown,
      mouse.isDown("scrollDown")
    ], [true, true, true, true, true]);
  });

  test("wheelDelta() reads the standard deltas on Apple platforms", (t) => {
    mockPlatform(t, "MacIntel");
    function wheelDelta(deltaMode: number) {
      return Mouse.wheelDelta({
        DOM_DELTA_PIXEL: 0,
        DOM_DELTA_LINE: 1,
        DOM_DELTA_PAGE: 2,
        deltaMode,
        deltaX: 60,
        deltaY: -240
      } as LegacyWheelEvent);
    }

    assert.deepEqual([0, 1, 2].map(wheelDelta), [[0.5, 2], [1, 1], [1, 1]]);
  });
});

describe("Controls.Mouse wheel source", () => {
  function createSourceDetector() {
    const { mouse, canvas } = createConnectedMouseFixture();

    return {
      mouse,
      detectSource(eventData: WheelEventData): ScrollSource | null {
        canvas.dispatchWheelEvent(eventData);
        mouse.update();

        return mouse.scrollSource;
      }
    };
  }

  const cases: Array<[string, WheelEventData, ScrollSource]> = [
    ["a whole notch", { wheelDeltaY: 120 }, "wheel"],
    ["a line-mode event", { wheelDeltaY: 36, deltaMode: 1 }, "wheel"],
    ["a partial notch", { wheelDeltaY: 36 }, "touchpad"],
    ["a partial horizontal notch", { wheelDeltaX: 36, shiftKey: true }, "touchpad"],
    ["a horizontal swipe", { wheelDeltaX: -120, deltaX: 100 }, "touchpad"],
    ["Shift turning the wheel horizontal", { wheelDeltaX: -120, deltaX: 100, shiftKey: true }, "wheel"],
    ["a pinch", { wheelDeltaY: 12, ctrlKey: true }, "zoom"],
    ["Ctrl+wheel", { wheelDeltaY: 120, ctrlKey: true }, "zoom"]
  ];
  for (const [name, eventData, expected] of cases) {
    test(`reads ${name} as ${expected}`, () => {
      assert.equal(createSourceDetector().detectSource(eventData), expected);
    });
  }

  test("a touchpad gesture lasts until a pause or a reset", () => {
    const { mouse, detectSource } = createSourceDetector();
    detectSource({ wheelDeltaY: 36, timeStamp: 0 });

    assert.equal(detectSource({ wheelDeltaY: 120, timeStamp: 200 }), "touchpad");
    assert.equal(detectSource({ wheelDeltaY: 120, timeStamp: 401 }), "wheel");

    detectSource({ wheelDeltaY: 36, timeStamp: 410 });
    mouse.reset();
    assert.equal(detectSource({ wheelDeltaY: 120, timeStamp: 420 }), "wheel");
  });

  test("scrollDevice overrides detection but still reports zooms", () => {
    const { mouse, detectSource } = createSourceDetector();
    mouse.scrollDevice = "touchpad";
    assert.equal(mouse.scrollDevice, "touchpad");
    assert.equal(detectSource({ wheelDeltaY: 120 }), "touchpad");

    mouse.scrollDevice = "wheel";
    assert.equal(detectSource({ wheelDeltaY: 36 }), "wheel");
    assert.equal(detectSource({ wheelDeltaY: 12, ctrlKey: true }), "zoom");
  });
});
