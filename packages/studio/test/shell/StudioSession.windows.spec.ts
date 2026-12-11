// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  MemoryStorageAdapter,
  type NotificationInit,
  type Notifier
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { TABS_STORAGE_KEY } from "../../src/browser/BrowserState.ts";
import { postFrom } from "../helpers/editorFrames.ts";
import {
  CAVE_RECORD,
  disposeSession,
  FakeCatalog,
  frameTargets,
  MAP_RECORD,
  MODEL_RECORD,
  session
} from "../helpers/studioSession.ts";

afterEach(disposeSession);

function recordNotifications(): { notifier: Notifier; titles: string[]; } {
  const titles: string[] = [];

  return {
    titles,
    notifier: {
      notify: (init: NotificationInit) => {
        titles.push(init.title);

        return {
          id: String(titles.length),
          update: () => undefined,
          dismiss: () => undefined
        };
      }
    }
  };
}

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
    const studio = session(
      new FakeCatalog([MAP_RECORD, CAVE_RECORD, MODEL_RECORD]),
      new MemoryStorageAdapter(),
      1
    );

    assert.equal(await studio.openAsset("map-1", { place: "window" }), true);
    await studio.openAsset("model-1");
    await studio.openAsset("map-2");

    assert.equal(opened().length, 1);
    assert.deepEqual(studio.tabs.ids(), ["map-1", "map-2"]);
    assert.deepEqual(studio.tabs.windowIds(), ["map-1"]);
    assert.deepEqual(frameTargets(), ["map-2"]);
    assert.equal(await studio.openAsset("map-1", { place: "window" }), true);
    assert.equal(opened().length, 1);
  });

  test("detaches a tab where it was dropped, and focuses its window on a second drop", async(t) => {
    const opened = popups(t);
    const studio = session(new FakeCatalog([MAP_RECORD]));
    await studio.openAsset("map-1");
    const at = {
      screenX: 900,
      screenY: 300
    };

    assert.equal(studio.detach("map-1", at), "moved");
    assert.equal(studio.detach("map-1", at), "focused");

    assert.equal(opened().length, 1);
    assert.deepEqual(studio.tabs.windowIds(), ["map-1"]);
  });

  test("toggles the window of the editor that asks, and of the active tab on Ctrl+Shift+O", async(t) => {
    const opened = popups(t);
    const studio = session(new FakeCatalog([MAP_RECORD, MODEL_RECORD]));
    await studio.openAsset("map-1");

    postFrom(document.querySelector("iframe")?.contentWindow ?? null, {
      type: "jolly-toggle-window"
    });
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
    const { notifier, titles } = recordNotifications();
    const studio = session(
      new FakeCatalog([MAP_RECORD, MODEL_RECORD]),
      new MemoryStorageAdapter(),
      undefined,
      { notifications: notifier }
    );
    await studio.openAsset("map-1");

    assert.equal(await studio.openAsset("model-1", { place: "window" }), false);
    assert.deepEqual(studio.tabs.ids(), ["map-1"]);
    studio.tabs.markUnsaved("map-1", true);
    pressWindowShortcut();

    assert.deepEqual(titles, [
      "The editor window did not open.",
      "The editor is still saving."
    ]);
  });

  for (const restoresWindows of [true, false]) {
    const verb = restoresWindows ? "reopens" : "docks";
    test(`${verb} the tabs that were in a window after a reload`, async(t) => {
      const opened = popups(t);
      const catalog = new FakeCatalog([MAP_RECORD, MODEL_RECORD]);
      const storage = new MemoryStorageAdapter();
      const first = session(catalog, storage, undefined, { restoresWindows });
      await first.openAsset("map-1");
      await first.openAsset("model-1", { place: "window" });
      assert.deepEqual(JSON.parse(storage.get(TABS_STORAGE_KEY) ?? "").windows, ["model-1"]);
      disposeSession();

      const second = session(catalog, storage, 1, { restoresWindows });
      await second.restoreTabs();

      assert.deepEqual(second.tabs.ids(), restoresWindows ? ["map-1", "model-1"] : ["map-1"]);
      assert.deepEqual(second.tabs.windowIds(), restoresWindows ? ["model-1"] : []);
      assert.equal(opened().length, restoresWindows ? 2 : 1);
    });
  }
});
