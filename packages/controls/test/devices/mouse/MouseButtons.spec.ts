// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createConnectedMouseFixture } from "./Mouse.fixture.ts";

describe("Controls.Mouse buttons", () => {
  test("a press and release publish once each, by name, index and sentinel", () => {
    const { mouse, canvas } = createConnectedMouseFixture();
    function states() {
      mouse.update();
      const { isDown, wasJustPressed, wasJustReleased } = mouse.buttonState("right");
      assert.deepEqual(
        [mouse.isDown("right"), mouse.wasJustPressed(2), mouse.wasJustReleased("ANY")],
        [isDown, wasJustPressed, wasJustReleased]
      );
      assert.deepEqual([mouse.isDown("ANY"), mouse.isDown("NONE")], [isDown, !isDown]);

      return [isDown, wasJustPressed, wasJustReleased, mouse.wasActive];
    }

    assert.deepEqual(states(), [false, false, false, false]);
    canvas.dispatchMouseEvent("mousedown", { button: 2 });
    assert.deepEqual(states(), [true, true, false, true]);
    assert.equal(mouse.isDown("left"), false);
    assert.deepEqual(states(), [true, false, false, true]);
    canvas.dispatchMouseEvent("mouseup", { button: 2 });
    assert.deepEqual(states(), [false, false, true, true]);
    assert.deepEqual(states(), [false, false, false, false]);
  });

  test("a double click is a one-update pulse, and an unknown button is ignored", () => {
    const { mouse, canvas } = createConnectedMouseFixture();
    canvas.dispatchMouseEvent("dblclick");
    canvas.dispatchMouseEvent("dblclick", { button: 7 });
    canvas.dispatchMouseEvent("mousedown", { button: 7 });

    mouse.update();
    assert.equal(mouse.buttonState("left").doubleClicked, true);
    assert.equal(mouse.isDown("ANY"), false);
    mouse.update();
    assert.equal(mouse.buttonState("left").doubleClicked, false);
  });

  test("emits each event, prevents its default and focuses the canvas", () => {
    const { mouse, canvas } = createConnectedMouseFixture();
    const events: unknown[] = [];
    mouse.on("down", (event) => events.push(event));
    mouse.on("move", (event) => events.push(event));
    mouse.on("up", (event) => events.push(event));

    const dispatched = (["mousedown", "mousemove", "mouseup"] as const)
      .map((type) => canvas.dispatchMouseEvent(type));

    assert.deepEqual(events, dispatched);
    assert.ok(dispatched.every((event) => event.defaultPrevented));
    assert.equal(canvas.focus.mock.callCount(), 1);
  });

  test("releases a button outside the canvas, and handles a bubbling event once", () => {
    const { mouse, canvas, documentAdapter } = createConnectedMouseFixture();
    const events: string[] = [];
    mouse.on("move", () => events.push("move"));
    mouse.on("up", () => events.push("up"));

    canvas.dispatchMouseEvent("mousedown");
    documentAdapter.dispatch("mousemove", canvas.dispatchMouseEvent("mousemove"));
    documentAdapter.dispatch("mouseup", canvas.dispatchMouseEvent("mouseup"));
    assert.deepEqual(events, ["move", "up"]);

    canvas.dispatchMouseEvent("mousedown", { button: 1 });
    documentAdapter.dispatch("mouseup", { button: 0 });
    documentAdapter.dispatch("mouseup", { button: 1 });
    mouse.update();
    assert.equal(mouse.isDown("middle"), false);
    assert.equal(mouse.wasJustReleased("middle"), true);
    assert.deepEqual(events, ["move", "up", "up"]);
  });

  test("reset() drops buttons, pending edges, motion, scroll and hovering", () => {
    const { mouse, canvas } = createConnectedMouseFixture();
    canvas.dispatchMouseEvent("mousemove", { clientX: 50, clientY: 60 });
    mouse.update();
    canvas.dispatchMouseEvent("mousedown");
    canvas.dispatchMouseEvent("mousemove", { clientX: 100, clientY: 200 });
    canvas.dispatchWheelEvent({ wheelDeltaY: 120 });

    mouse.reset();
    mouse.update();

    assert.equal(mouse.isDown("ANY"), false);
    assert.equal(mouse.wasJustPressed("left"), false);
    assert.deepEqual(mouse.position, { x: 0, y: 0 });
    assert.equal(mouse.isMoving(), false);
    assert.equal(mouse.isScrolling(), false);
    assert.equal(mouse.hovering, false);
  });

  test("disconnect() stops listening to the canvas and the document", () => {
    const { mouse, canvas, changePointerLock } = createConnectedMouseFixture();
    const states: string[] = [];
    mouse.on("lockStateChange", (state) => states.push(state));
    mouse.disconnect();

    canvas.dispatchMouseEvent("mousedown");
    canvas.dispatchMouseEvent("mousemove", { clientX: 10, clientY: 10 });
    changePointerLock(canvas);
    mouse.update();

    assert.equal(mouse.isDown("ANY"), false);
    assert.equal(mouse.isMoving(), false);
    assert.deepEqual(states, []);
  });
});
