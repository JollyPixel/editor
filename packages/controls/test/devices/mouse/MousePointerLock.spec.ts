// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createConnectedMouseFixture } from "./Mouse.fixture.ts";

describe("Controls.Mouse pointer lock", () => {
  test("accumulates locked movement and publishes it once", () => {
    const { mouse, canvas, changePointerLock } = createConnectedMouseFixture();
    mouse.lock();
    canvas.dispatchMouseEvent("mousemove", { movementX: 50 });
    changePointerLock(canvas);

    canvas.dispatchMouseEvent("mousemove", { movementX: 5, movementY: 3 });
    canvas.dispatchMouseEvent("mousemove", { movementX: 2, movementY: -1 });
    mouse.update();
    assert.deepEqual(mouse.delta, { x: 7, y: 2 });

    mouse.update();
    assert.deepEqual(mouse.delta, { x: 0, y: 0 });
  });

  test("a click requests a wanted lock until it is granted", () => {
    const { mouse, canvas, changePointerLock } = createConnectedMouseFixture();
    function requestsAfterClick() {
      canvas.requestPointerLock.mock.resetCalls();
      canvas.dispatchMouseEvent("mousedown");
      const requestsOnDown = canvas.requestPointerLock.mock.callCount();
      canvas.dispatchMouseEvent("mouseup");

      return [requestsOnDown, canvas.requestPointerLock.mock.callCount()];
    }

    assert.deepEqual(requestsAfterClick(), [0, 0]);
    mouse.lock();
    assert.deepEqual(requestsAfterClick(), [1, 2]);
    changePointerLock(canvas);
    assert.deepEqual(requestsAfterClick(), [0, 0]);
  });

  test("emits lockStateChange only when the lock changes or fails", () => {
    const { mouse, canvas, documentAdapter, changePointerLock } = createConnectedMouseFixture();
    const states: string[] = [];
    mouse.on("lockStateChange", (state) => states.push(state));

    changePointerLock(null);
    documentAdapter.dispatch("pointerlockerror", {});
    assert.deepEqual(states, []);

    changePointerLock(canvas);
    changePointerLock(canvas);
    assert.equal(mouse.locked, true);
    changePointerLock(null);
    assert.equal(mouse.locked, false);
    changePointerLock(canvas);
    documentAdapter.dispatch("pointerlockerror", {});
    documentAdapter.dispatch("pointerlockerror", {});
    assert.deepEqual(states, ["locked", "unlocked", "locked", "unlocked"]);
  });

  test("unlock() exits a granted lock and clears a pending one", () => {
    const { mouse, canvas, documentAdapter, changePointerLock } = createConnectedMouseFixture();
    mouse.lock();
    mouse.unlock();
    assert.equal(documentAdapter.exitPointerLock.mock.callCount(), 0);
    canvas.dispatchMouseEvent("mousemove", { clientX: 120, clientY: 80 });
    mouse.update();
    assert.deepEqual(mouse.position, { x: 120, y: 80 });

    mouse.lock();
    changePointerLock(canvas);
    mouse.unlock();
    assert.equal(documentAdapter.exitPointerLock.mock.callCount(), 1);
  });
});
