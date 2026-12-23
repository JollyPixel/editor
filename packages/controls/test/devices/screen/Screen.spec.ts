// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { Screen } from "../../../src/index.ts";
import * as mocks from "../../mocks/index.ts";

function createConnectedScreenFixture() {
  const canvas = new mocks.CanvasAdapter();
  const documentAdapter = new mocks.DocumentAdapter();
  const screen = new Screen({ canvas, documentAdapter });
  screen.connect();
  const states: string[] = [];
  screen.on("stateChange", (state) => states.push(state));

  return {
    screen,
    canvas,
    documentAdapter,
    states,
    changeFullscreen(element: unknown) {
      documentAdapter.fullscreenElement = element;
      documentAdapter.dispatch("fullscreenchange", {});
    }
  };
}

describe("Controls.Screen", () => {
  test("size and bounds follow the canvas client size", () => {
    const { screen } = createConnectedScreenFixture();

    assert.deepEqual(screen.size, { x: 800, y: 600 });
    assert.deepEqual(screen.bounds, { left: -400, right: 400, top: 300, bottom: -300 });
  });

  test("emits stateChange only when fullscreen changes or fails", () => {
    const { screen, canvas, documentAdapter, states, changeFullscreen } = createConnectedScreenFixture();

    changeFullscreen(null);
    documentAdapter.dispatch("fullscreenerror", {});
    assert.deepEqual(states, []);
    changeFullscreen(canvas);
    changeFullscreen(canvas);
    assert.equal(screen.wasFullscreen, true);
    changeFullscreen(null);
    assert.equal(screen.wasFullscreen, false);
    changeFullscreen(canvas);
    documentAdapter.dispatch("fullscreenerror", {});
    documentAdapter.dispatch("fullscreenerror", {});
    assert.deepEqual(states, ["active", "suspended", "active", "suspended"]);
  });

  test("exit() leaves fullscreen only when the canvas owns it", () => {
    const { screen, canvas, documentAdapter, changeFullscreen } = createConnectedScreenFixture();
    screen.enter();
    screen.exit();
    assert.equal(screen.wantsFullscreen, false);
    assert.equal(documentAdapter.exitFullscreen.mock.callCount(), 0);

    changeFullscreen(canvas);
    screen.exit();
    assert.equal(screen.wasFullscreen, false);
    assert.equal(documentAdapter.exitFullscreen.mock.callCount(), 1);
  });

  for (const gesture of ["mousedown", "mouseup", "touchend"]) {
    test(`a ${gesture} on the canvas requests a wanted fullscreen until active`, () => {
      const { screen, canvas, changeFullscreen } = createConnectedScreenFixture();
      function requestsAfterGesture() {
        canvas.dispatch(gesture, {});

        return canvas.requestFullscreen.mock.callCount();
      }

      assert.equal(requestsAfterGesture(), 0);
      screen.enter();
      assert.equal(requestsAfterGesture(), 1);
      changeFullscreen(canvas);
      assert.equal(requestsAfterGesture(), 1);
    });
  }

  test("disconnect() stops listening to gestures and fullscreen changes", () => {
    const { screen, canvas, documentAdapter, states, changeFullscreen } = createConnectedScreenFixture();
    screen.enter();
    screen.disconnect();

    canvas.dispatch("mousedown", {});
    changeFullscreen(canvas);
    screen.wasFullscreen = true;
    documentAdapter.dispatch("fullscreenerror", {});

    assert.equal(canvas.requestFullscreen.mock.callCount(), 0);
    assert.deepEqual(states, []);
  });
});
