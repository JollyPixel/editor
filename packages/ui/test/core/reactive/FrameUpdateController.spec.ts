// Import Node.js Dependencies
import {
  afterEach,
  beforeEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FrameUpdateController
} from "../../../src/core/reactive/FrameUpdateController.ts";
import { recordingHost } from "../../helpers/core/reactive/host.ts";

describe("FrameUpdateController", () => {
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  let original: Pick<
    typeof globalThis,
    "requestAnimationFrame" | "cancelAnimationFrame"
  >;

  function runFrame(): void {
    const callbacks = [...frames.values()];
    frames.clear();
    for (const callback of callbacks) {
      callback(0);
    }
  }

  beforeEach(() => {
    original = {
      requestAnimationFrame: globalThis.requestAnimationFrame,
      cancelAnimationFrame: globalThis.cancelAnimationFrame
    };
    globalThis.requestAnimationFrame = (callback) => {
      frames.set(++nextFrame, callback);

      return nextFrame;
    };
    globalThis.cancelAnimationFrame = (handle) => {
      frames.delete(handle);
    };
  });

  afterEach(() => {
    frames.clear();
    Object.assign(globalThis, original);
  });

  test("updates the host once per frame however often it is scheduled", () => {
    const host = recordingHost();
    const frame = new FrameUpdateController(host);
    frame.hostConnected();

    frame.schedule();
    frame.schedule();
    runFrame();
    frame.schedule();
    runFrame();

    assert.equal(host.updates, 2);
  });

  test("requests no frame while the host is disconnected, and resumes once it reconnects", () => {
    const host = recordingHost();
    const frame = new FrameUpdateController(host);
    frame.hostConnected();

    frame.schedule();
    frame.hostDisconnected();
    frame.schedule();
    assert.equal(frames.size, 0);

    frame.hostConnected();
    runFrame();
    assert.equal(host.updates, 1);

    frame.hostDisconnected();
    frame.hostConnected();
    assert.equal(frames.size, 0);
  });
});
