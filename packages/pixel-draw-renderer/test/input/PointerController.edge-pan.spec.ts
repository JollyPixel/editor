// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createPointerSetup } from "../helpers/input/pointer.ts";
import { FakeFrames } from "../helpers/frames.ts";

function startDrag(
  t: TestContext,
  edgePans = true
) {
  const frames = new FakeFrames(t);
  const setup = createPointerSetup({ zoom: 16, edgePans });
  setup.send("mousedown");

  return {
    ...setup,
    frames,
    run(
      elapsedMs?: number
    ): void {
      for (let frame = 0; frame < 4; frame++) {
        frames.run(elapsedMs);
      }
    }
  };
}

describe("PointerController edge pan", () => {
  test("pans each frame while the cursor rests in the edge band, replaying the drag under it", (t) => {
    const { calls, viewport, run, send } = startDrag(t);

    send("mousemove", 192);
    run();

    assert.deepEqual(viewport.camera, { x: -21, y: 8 });
    assert.equal(calls.at(-1), "move primary 13,5");
  });

  test("keeps panning past the canvas edge until the texture's far edge clears the band", (t) => {
    const { inputWindow, viewport, run, send } = startDrag(t);

    send("mousemove", 300, {}, inputWindow);
    run(100);

    assert.equal(viewport.camera.x, -88);
  });

  test("stops once the texture edge is in view, and resumes when the view changes", (t) => {
    const { frames, viewport, run, send } = startDrag(t);

    send("mousemove", 10);
    run(100);
    assert.equal(viewport.camera.x, 32);
    assert.equal(frames.length, 0);

    viewport.applyPan(-50, 0);
    assert.equal(frames.length, 1);
  });

  test("stops when the cursor leaves the band, the drag ends or the controller is destroyed", (t) => {
    const { controller, frames, send } = startDrag(t);

    for (const stop of [
      () => send("mousemove", 100),
      () => send("mouseup", 192),
      () => controller.destroy()
    ]) {
      send("mousedown");
      send("mousemove", 192);
      assert.equal(frames.length, 1);

      stop();
      assert.equal(frames.length, 0);
    }
  });

  test("never starts during a middle-drag pan or when the actions don't edge-pan", (t) => {
    const panning = startDrag(t);
    panning.send("mousedown", 100, { button: 1, buttons: 5 });
    panning.send("mousemove", 192, { buttons: 5 });
    assert.equal(panning.frames.length, 0);

    const drawing = startDrag(t, false);
    drawing.send("mousemove", 192);
    assert.equal(drawing.frames.length, 0);
  });
});
