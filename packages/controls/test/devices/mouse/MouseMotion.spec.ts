// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createConnectedMouseFixture } from "./Mouse.fixture.ts";
import { createTouch } from "../../mocks/index.ts";

describe("Controls.Mouse motion", () => {
  test("publishes the canvas position and the delta since the last update", () => {
    const { mouse, canvas } = createConnectedMouseFixture();
    function move(clientX: number, clientY: number) {
      canvas.dispatchMouseEvent("mousemove", { clientX, clientY });
      mouse.update();
    }

    move(100, 150);
    assert.deepEqual([mouse.position, mouse.delta], [{ x: 100, y: 150 }, { x: 100, y: 150 }]);
    move(120, 160);
    assert.deepEqual([mouse.position, mouse.delta], [{ x: 120, y: 160 }, { x: 20, y: 10 }]);
    assert.equal(mouse.isMoving(), true);
    move(120, 170);
    assert.equal(mouse.isMoving(), true);

    mouse.update();
    assert.deepEqual(mouse.delta, { x: 0, y: 0 });
    assert.equal(mouse.isMoving(), false);
  });

  test("converts the position and the delta to viewport and world space", () => {
    const { mouse, canvas } = createConnectedMouseFixture();
    canvas.dispatchMouseEvent("mousemove", { clientX: 600, clientY: 75 });
    mouse.update();

    assert.deepEqual(mouse.viewportPosition, { x: 0.5, y: 0.75 });
    assert.deepEqual(mouse.worldPosition, { x: 200, y: 225 });
    assert.deepEqual(mouse.viewportDelta(), { x: 600, y: -75 });
    assert.deepEqual(mouse.viewportDelta(true), { x: 1.5, y: -0.25 });
  });

  test("only reads the canvas layout when the event exposes no offsets", () => {
    const { mouse, canvas } = createConnectedMouseFixture();
    canvas.rect = { left: 100, top: 50 };

    canvas.dispatchMouseEvent("mousemove", { clientX: 250, clientY: 210 });
    mouse.update();
    assert.deepEqual(mouse.position, { x: 150, y: 160 });
    assert.equal(canvas.getBoundingClientRect.mock.callCount(), 0);

    canvas.dispatchMouseEvent("mousemove", { clientX: 260, clientY: 230, offsetX: undefined });
    mouse.update();
    assert.deepEqual(mouse.position, { x: 160, y: 180 });
    assert.equal(canvas.getBoundingClientRect.mock.callCount(), 1);
  });

  test("tracks movement outside the canvas only while dragging", () => {
    const { mouse, canvas, documentAdapter } = createConnectedMouseFixture();
    let moves = 0;
    mouse.on("move", () => moves++);
    canvas.rect = { left: 10, top: 5 };
    const move = { clientX: 40, clientY: 20 };

    documentAdapter.dispatch("mousemove", move);
    mouse.update();
    assert.deepEqual(mouse.position, { x: 0, y: 0 });

    canvas.dispatchMouseEvent("mousedown", { button: 4 });
    documentAdapter.dispatch("mousemove", move);
    mouse.update();
    assert.deepEqual(mouse.position, { x: 30, y: 15 });
    assert.equal(moves, 1);
  });

  for (const end of ["touchend", "touchcancel"] as const) {
    test(`the first touch drives the left button and the position until ${end}`, () => {
      const { mouse, canvas } = createConnectedMouseFixture();
      canvas.dispatchTouchEvent("touchstart", [createTouch(4096, 100, 150)]);
      mouse.update();
      assert.equal(mouse.wasJustPressed("left"), true);
      assert.equal(mouse.hovering, true);
      assert.deepEqual(mouse.position, { x: 100, y: 150 });

      canvas.dispatchTouchEvent("touchstart", [createTouch(2, 300, 300)]);
      canvas.dispatchTouchEvent("touchmove", [createTouch(2, 310, 310)]);
      canvas.dispatchTouchEvent("touchend", [createTouch(2, 310, 310)]);
      mouse.update();
      assert.equal(mouse.isDown("left"), true);
      assert.deepEqual(mouse.position, { x: 100, y: 150 });

      canvas.dispatchTouchEvent("touchmove", [createTouch(4096, 120, 160)]);
      mouse.update();
      assert.deepEqual(mouse.delta, { x: 20, y: 10 });

      canvas.dispatchTouchEvent(end, [createTouch(4096, 120, 160)]);
      mouse.update();
      assert.equal(mouse.wasJustReleased("left"), true);
      assert.equal(mouse.hovering, false);
    });
  }

  test("emits enter and leave only when hovering changes", () => {
    const { mouse, canvas } = createConnectedMouseFixture();
    const events: string[] = [];
    mouse.on("enter", () => events.push("enter"));
    mouse.on("leave", () => events.push("leave"));
    const hovering = [mouse.hovering];

    for (const type of ["mouseenter", "mouseenter", "mouseleave", "mouseleave"]) {
      canvas.dispatch(type, {});
      hovering.push(mouse.hovering);
    }
    canvas.dispatchMouseEvent("mousemove");

    assert.deepEqual(hovering, [false, true, true, false, false]);
    assert.deepEqual(events, ["enter", "leave", "enter"]);
  });

  test("visible toggles the canvas cursor", () => {
    const { mouse, canvas } = createConnectedMouseFixture();
    assert.equal(mouse.visible, true);
    mouse.visible = false;
    assert.deepEqual([mouse.visible, canvas.style.cursor], [false, "none"]);
    mouse.visible = true;
    assert.deepEqual([mouse.visible, canvas.style.cursor], [true, "auto"]);
  });
});
