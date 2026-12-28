// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { BrowserState } from "../../src/browser/BrowserState.ts";
import {
  postFrom,
  postFromFrame
} from "../helpers/editorFrames.ts";
import {
  disposeSession,
  frameTargets,
  session
} from "../helpers/studioSession.ts";
import { notificationQueue } from "../helpers/notifications.ts";

afterEach(disposeSession);

function popups(
  t: TestContext
): () => Window[] {
  const open = t.mock.method(window, "open");

  return () => open.mock.calls.map(({ result }) => {
    assert.ok(result);

    return result;
  });
}

function pressWindowShortcut(): void {
  window.dispatchEvent(new KeyboardEvent("keydown", {
    code: "KeyO",
    ctrlKey: true,
    shiftKey: true,
    cancelable: true
  }));
}

describe("StudioSession editor windows", () => {
  test("opens an asset in its own window without loading a frame or counting it toward the cap", async(t) => {
    const opened = popups(t);
    const studio = session({ cap: 1 });

    assert.equal(await studio.openAsset("map-1", { place: "window" }), true);
    await studio.openAsset("model-1");
    await studio.openAsset("map-2");

    assert.deepEqual(studio.tabs.ids(), ["map-1", "map-2"]);
    assert.deepEqual(studio.tabs.windowIds(), ["map-1"]);
    assert.deepEqual(frameTargets(), ["map-2"]);
    assert.equal(await studio.openAsset("map-1", { place: "window" }), true);
    assert.equal(opened().length, 1);
  });

  test("detaches a tab where it was dropped, and focuses its window on a second drop", async(t) => {
    const opened = popups(t);
    const studio = session();
    await studio.openAsset("map-1");
    const at = {
      screenX: 900,
      screenY: 300
    };

    assert.equal(studio.detach("map-1", at), "moved");
    assert.equal(studio.detach("map-1", at), "focused");
    assert.equal(studio.detach("missing", at), "missing");
    assert.equal(opened().length, 1);
    assert.deepEqual(studio.tabs.windowIds(), ["map-1"]);
  });

  test("toggles the window of the editor that asks, and of the active tab on Ctrl+Shift+O", async(t) => {
    const opened = popups(t);
    const studio = session();
    await studio.openAsset("map-1");

    postFromFrame({ type: "jolly-toggle-window" });
    const [map] = opened();
    postFrom(map, { type: "jolly-toggle-window" });
    assert.equal(map.closed, true);

    await studio.openAsset("model-1");
    pressWindowShortcut();
    assert.equal(opened().length, 2);
    assert.equal(studio.tabs.inWindow("model-1"), true);
  });

  test("tells why an editor stays in its tab", async(t) => {
    t.mock.method(window, "open", () => null);
    const notifications = notificationQueue();
    const studio = session({ notifications });
    await studio.openAsset("map-1");

    assert.equal(await studio.openAsset("model-1", { place: "window" }), false);
    assert.deepEqual(studio.tabs.ids(), ["map-1"]);
    studio.tabs.markUnsaved("map-1", true);
    pressWindowShortcut();

    assert.deepEqual(notifications.entries.map(({ title }) => title).sort(), [
      "The editor is still saving.",
      "The editor window did not open."
    ]);
  });

  for (const [verb, restoresWindows, ids, windows] of [
    ["reopens", true, ["map-1", "model-1"], ["model-1"]],
    ["docks", false, ["map-1"], []]
  ] as const) {
    test(`${verb} the tabs that were in a window after a reload`, async(t) => {
      const opened = popups(t);
      const storage = new MemoryStorageAdapter();
      const first = session({ storage, restoresWindows });
      await first.openAsset("map-1");
      await first.openAsset("model-1", { place: "window" });
      assert.deepEqual(new BrowserState(storage).tabs.windows, ["model-1"]);
      disposeSession();

      const second = session({ storage, cap: 1, restoresWindows });
      await second.restoreTabs();

      assert.deepEqual(second.tabs.ids(), ids);
      assert.deepEqual(second.tabs.windowIds(), windows);
      assert.equal(opened().length, 1 + windows.length);
    });
  }
});
