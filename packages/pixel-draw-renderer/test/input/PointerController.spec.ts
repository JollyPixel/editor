// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PointerController } from "#src/input/PointerController.ts";
import { createPointerSetup } from "../helpers/input/pointer.ts";
import { wheel } from "../helpers/events.ts";

describe("PointerController", () => {
  test("hover reports positions relative to the canvas bounds, reading them once", (t) => {
    const { canvas, hovers, send } = createPointerSetup();
    const bounds = t.mock.method(
      canvas,
      "getBoundingClientRect",
      () => new window.DOMRect(30, 20, 200, 200)
    );

    send("mousemove", 130, { clientY: 120 });
    assert.equal(bounds.mock.callCount(), 1);
    send("mousemove", 1000);
    send("mouseleave");

    assert.deepEqual(hovers[0], {
      canvas: { x: 100, y: 100 },
      texture: { x: 8, y: 8 },
      boundedTexture: { x: 8, y: 8 }
    });
    assert.equal(hovers[1]?.boundedTexture, null);
    assert.equal(hovers[2], null);
  });

  describe("drags", () => {
    for (const [slot, button, buttons] of [
      ["primary", 0, 1],
      ["secondary", 2, 2]
    ] as const) {
      test(`a ${slot} drag reports its press, moves and release once`, () => {
        const { calls, send } = createPointerSetup();

        send("mousedown", 100, { button, buttons, ctrlKey: true });
        send("mousemove", 110, { buttons });
        send("mousemove", 114, { buttons: 3 });
        send("mousemove", 118, { buttons: 0 });
        send("mouseup", 110, { button });
        send("mousemove", 110, { buttons });

        assert.deepEqual(calls, [
          `down ${slot} 8,8 ctrl`,
          `move ${slot} 10,8`,
          `move ${slot} 11,8`,
          `up ${slot}`,
          "mouse-up"
        ]);
      });
    }

    test("a press the actions don't track reports no move or release", () => {
      const { calls, send } = createPointerSetup({ tracksDrags: false });

      send("mousedown");
      send("mousemove", 110);
      send("mouseup");

      assert.deepEqual(calls, ["down primary 8,8", "mouse-up"]);
    });

    test("continues and ends outside the canvas", () => {
      const { calls, inputWindow, send } = createPointerSetup();

      send("mousedown");
      send("mousemove", 220, {}, inputWindow);
      send("mouseup", 220, {}, inputWindow);
      send("mousemove", 230, {}, inputWindow);

      assert.deepEqual(calls, [
        "down primary 8,8",
        "move primary 38,8",
        "up primary",
        "mouse-up"
      ]);
    });

    test("ignores the presses and releases of another button", () => {
      const { calls, send } = createPointerSetup();

      send("mousedown");
      send("mousedown", 110, { button: 2, buttons: 3 });
      send("mousedown", 110, { button: 3, buttons: 9 });
      send("mouseup", 110, { button: 2 });
      send("mousemove", 110);

      assert.deepEqual(calls, [
        "down primary 8,8",
        "mouse-up",
        "move primary 10,8"
      ]);
    });

    test("a press after a missed release ends the stale drag first", () => {
      const { calls, send } = createPointerSetup();

      send("mousedown");
      send("mousedown", 110, { button: 2, buttons: 2 });

      assert.deepEqual(calls, [
        "down primary 8,8",
        "up primary",
        "down secondary 10,8"
      ]);
    });

    test("replays at the still cursor when a middle-drag pans the view", () => {
      const { calls, inputWindow, send } = createPointerSetup();

      send("mousedown");
      send("mousedown", 100, { button: 1, buttons: 5 });
      send("mousemove", 120, {}, inputWindow);

      assert.deepEqual(calls.slice(1), ["pan-start", "move primary 3,8"]);
    });
  });

  test("the middle button, or the primary one when it pans, pans the view", (t) => {
    for (const [button, pansOnPrimary] of [[1, false], [0, true]] as const) {
      const { calls, inputWindow, viewport, send } = createPointerSetup({ pansOnPrimary });
      const applyPan = t.mock.method(viewport, "applyPan");

      send("mousedown", 100, { button });
      send("mousemove", 130, { clientY: 118 }, inputWindow);
      send("mousemove", 135, { clientY: 118 }, inputWindow);
      send("mouseup", 135, { button });
      send("mousemove", 140, {}, inputWindow);

      assert.deepEqual(
        applyPan.mock.calls.map((call) => call.arguments),
        [[30, 18], [5, 0]]
      );
      assert.deepEqual(calls.sort(), ["mouse-up", "pan-end", "pan-start"]);
    }
  });

  test("a window blur ends the drag and the pan", () => {
    const { calls, inputWindow, send } = createPointerSetup();
    send("mousedown");
    send("mousedown", 100, { button: 1, buttons: 5 });
    calls.length = 0;

    inputWindow.dispatchEvent(new Event("blur"));
    send("mousemove", 110);
    send("mouseup");

    assert.deepEqual(calls, ["pan-end", "up primary", "blur", "mouse-up"]);
  });

  test("listens to the global window by default", () => {
    const { actions, calls, viewport } = createPointerSetup();
    const controller = new PointerController({
      canvas: document.createElement("canvas"),
      viewport,
      actions
    });

    window.dispatchEvent(new Event("blur"));
    controller.destroy();
    window.dispatchEvent(new Event("blur"));

    assert.deepEqual(calls, ["blur"]);
  });

  test("suppresses the browser context menu without any action", () => {
    const { calls, send } = createPointerSetup();

    assert.ok(send("contextmenu", 100, { button: 2 }).defaultPrevented);
    assert.deepEqual(calls, []);
  });

  test("destroy detaches from the canvas, the window and the viewport", () => {
    const { calls, canvas, controller, hovers, inputWindow, viewport, send } =
      createPointerSetup();
    send("mousedown");
    calls.length = 0;

    controller.destroy();
    viewport.applyPan(10, 0);
    for (const type of ["mousemove", "mouseleave", "mouseup", "mousedown"]) {
      send(type);
      send(type, 100, {}, inputWindow);
    }
    inputWindow.dispatchEvent(new Event("blur"));
    const wheelEvent = wheel({ deltaY: 1 });
    canvas.dispatchEvent(wheelEvent);

    assert.deepEqual(calls, []);
    assert.deepEqual(hovers, []);
    assert.equal(wheelEvent.defaultPrevented, false);
    assert.equal(send("contextmenu").defaultPrevented, false);
  });

  describe("wheel", () => {
    test("zooms by the delta normalized to pixels, then reports the hover", (t) => {
      const { canvas, hovers, viewport } = createPointerSetup();
      const applyZoom = t.mock.method(viewport, "applyZoom");

      for (const [deltaY, deltaMode] of [[100, 0], [3, 1], [2, 2]]) {
        canvas.dispatchEvent(
          wheel({ deltaY, deltaMode, clientX: 40, clientY: 50 })
        );
      }

      assert.deepEqual(
        applyZoom.mock.calls.map((call) => call.arguments),
        [[100, 40, 50], [48, 40, 50], [200, 40, 50]]
      );
      assert.equal(hovers.length, 3);
    });

    test("ctrl+wheel zooms only when the actions don't handle it", (t) => {
      for (const handlesCtrlWheel of [true, false]) {
        const { calls, canvas, inputWindow, viewport } =
          createPointerSetup({ handlesCtrlWheel });
        const applyZoom = t.mock.method(viewport, "applyZoom");
        const event = wheel({ deltaY: -8, ctrlKey: true });

        inputWindow.dispatchEvent(
          new KeyboardEvent("keydown", { ctrlKey: true })
        );
        canvas.dispatchEvent(event);

        assert.deepEqual(calls, ["ctrl-wheel -8"]);
        assert.equal(applyZoom.mock.callCount(), handlesCtrlWheel ? 0 : 1);
        assert.ok(event.defaultPrevented);
      }
    });

    test("ctrl+wheel without a held Control key is a pinch", (t) => {
      const { calls, canvas, inputWindow, viewport, send } =
        createPointerSetup({ handlesCtrlWheel: true });
      const applyScale = t.mock.method(viewport, "applyScale");
      function pinch(
        deltaY: number
      ): void {
        canvas.dispatchEvent(wheel({ deltaY, ctrlKey: true }));
      }

      pinch(-3);
      inputWindow.dispatchEvent(new KeyboardEvent("keydown", { ctrlKey: true }));
      inputWindow.dispatchEvent(new KeyboardEvent("keyup"));
      pinch(5);
      assert.deepEqual(calls, []);

      send("mousemove", 100, { buttons: 0, ctrlKey: true });
      pinch(-8);
      assert.deepEqual(calls, ["ctrl-wheel -8"]);

      inputWindow.dispatchEvent(new Event("blur"));
      pinch(1);
      assert.deepEqual(
        applyScale.mock.calls.map((call) => call.arguments[0]),
        [Math.exp(0.03), Math.exp(-0.05), Math.exp(-0.01)]
      );
    });
  });
});
