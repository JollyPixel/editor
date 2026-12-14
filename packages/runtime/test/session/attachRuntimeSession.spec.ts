// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, test } from "node:test";

// Import Third-party Dependencies
import {
  GameLoop,
  ManualFrameSource
} from "@jolly-pixel/loop";

// Import Internal Dependencies
import {
  attachRuntimeSession,
  type RuntimeSessionHost
} from "../../src/session/attachRuntimeSession.ts";
import {
  RuntimeSessionSettings,
  type RuntimeSessionOptions
} from "../../src/session/RuntimeSessionSettings.ts";
import { OverlayLayer } from "../../src/overlay/OverlayLayer.ts";

describe("attachRuntimeSession", () => {
  test("claims canvas focus and keypresses with every option off", () => {
    const { host, session, dispose } = startSession({ focusCanvas: false });

    try {
      const keypress = new KeyboardEvent("keypress", { cancelable: true });
      host.canvas.dispatchEvent(keypress);

      assert.equal(document.activeElement, host.canvas);
      assert.equal(keypress.defaultPrevented, true);

      session.abort();
      const afterDispose = new KeyboardEvent("keypress", { cancelable: true });
      host.canvas.dispatchEvent(afterDispose);
      assert.equal(afterDispose.defaultPrevented, false);
    }
    finally {
      dispose();
    }
  });

  test("refocuses the canvas on a page click until aborted", () => {
    const { host, session, dispose } = startSession({});

    try {
      host.canvas.blur();
      document.body.click();
      assert.equal(document.activeElement, host.canvas);

      session.abort();
      host.canvas.blur();
      document.body.click();
      assert.notEqual(document.activeElement, host.canvas);
    }
    finally {
      dispose();
    }
  });

  test("in viewport mode, refocuses the canvas on pointer entry and not on a page click", () => {
    const { host, dispose } = startSession({ focusCanvas: "viewport" });
    const button = document.createElement("button");
    document.body.appendChild(button);

    try {
      button.focus();
      button.click();
      assert.equal(document.activeElement, button);

      host.canvas.dispatchEvent(new window.Event("pointerenter"));
      assert.equal(document.activeElement, host.canvas);
    }
    finally {
      button.remove();
      dispose();
    }
  });

  test("mounts the focus hint and removes it on abort", () => {
    const { host, session, dispose } = startSession({ focusHint: true });

    try {
      assert.equal(host.overlay.element.childElementCount, 1);

      session.abort();
      assert.equal(host.overlay.element.childElementCount, 0);
    }
    finally {
      dispose();
    }
  });

  test("wakes the loop on page activity only when rendering on demand", (t) => {
    const continuous = startSession({});
    const onDemand = startSession({ renderOnDemand: true });
    const continuousWake = t.mock.method(continuous.host.loop, "invalidate");
    const onDemandWake = t.mock.method(onDemand.host.loop, "invalidate");

    try {
      document.dispatchEvent(new KeyboardEvent("keydown"));
      window.dispatchEvent(new window.Event("gamepadconnected"));
      assert.equal(continuousWake.mock.callCount(), 0);
      assert.equal(onDemandWake.mock.callCount(), 2);

      onDemand.session.abort();
      document.dispatchEvent(new KeyboardEvent("keydown"));
      window.dispatchEvent(new window.Event("gamepadconnected"));
      assert.equal(onDemandWake.mock.callCount(), 2);
    }
    finally {
      continuous.dispose();
      onDemand.dispose();
    }
  });

  test("suspendWhenHidden waits for the first frame", () => {
    let frames = 0;
    const { dispose } = startSession(
      { suspendWhenHidden: true },
      () => {
        frames++;

        return Promise.withResolvers<void>().promise;
      }
    );

    assert.equal(frames, 1);
    dispose();
  });
});

function startSession(
  options: RuntimeSessionOptions,
  nextFrame: () => Promise<void> = () => Promise.resolve()
) {
  const canvas = document.createElement("canvas");
  canvas.tabIndex = -1;
  document.body.appendChild(canvas);
  const host: RuntimeSessionHost = {
    canvas,
    overlay: new OverlayLayer(canvas),
    loop: new GameLoop({ source: new ManualFrameSource() }),
    nextFrame,
    world: {
      input: {
        gamepad: {
          connectedGamepads: 0,
          wasActive: false,
          sample: () => undefined
        }
      }
    }
  };
  const session = new AbortController();
  attachRuntimeSession(
    host,
    new RuntimeSessionSettings(options),
    session.signal
  );

  return {
    host,
    session,
    dispose(): void {
      session.abort();
      host.overlay.dispose();
      canvas.remove();
    }
  };
}
