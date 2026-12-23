// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BrowserDocumentAdapter,
  BrowserWindowAdapter
} from "../../src/adapters/index.ts";
import { DocumentAdapter } from "../mocks/index.ts";
import { stubGlobal } from "../helpers/globals.ts";

describe("Controls.Adapters", () => {
  for (const [name, Adapter] of [
    ["document", BrowserDocumentAdapter],
    ["window", BrowserWindowAdapter]
  ] as const) {
    test(`${Adapter.name} adds and removes listeners on the ${name}`, (t) => {
      const target = stubGlobal(t, name, new EventTarget());
      const adapter = new Adapter();
      const listener = t.mock.fn(() => undefined);

      adapter.addEventListener("ping", listener);
      target.dispatchEvent(new Event("ping"));
      adapter.removeEventListener("ping", listener);
      target.dispatchEvent(new Event("ping"));

      assert.equal(listener.mock.callCount(), 1);
    });
  }

  test("BrowserDocumentAdapter reads and exits the active fullscreen and pointer lock", (t) => {
    const target = stubGlobal(t, "document", new DocumentAdapter());
    const adapter = new BrowserDocumentAdapter();
    function exits() {
      adapter.exitFullscreen();
      adapter.exitPointerLock();

      return [target.exitFullscreen.mock.callCount(), target.exitPointerLock.mock.callCount()];
    }

    assert.deepEqual(exits(), [0, 0]);
    target.fullscreenElement = "fullscreen";
    target.pointerLockElement = "locked";
    assert.deepEqual([adapter.fullscreenElement, adapter.pointerLockElement], ["fullscreen", "locked"]);
    assert.deepEqual(exits(), [1, 1]);
  });

  test("BrowserWindowAdapter polls and vibrates through the navigator", (t) => {
    const gamepads = [null];
    const vibrate = t.mock.fn(() => true);
    stubGlobal(t, "navigator", { getGamepads: () => gamepads, vibrate });
    const { navigator } = new BrowserWindowAdapter();

    assert.equal(navigator.pollGamepads(), gamepads);
    assert.equal(navigator.vibrate([100, 50]), true);
    assert.deepEqual(vibrate.mock.calls[0].arguments, [[100, 50]]);
  });
});
