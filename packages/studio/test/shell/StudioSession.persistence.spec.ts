// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { TABS_STORAGE_KEY } from "../../src/browser/BrowserState.ts";
import { SETTINGS_TAB_ID } from "../../src/shell/studioPages.ts";
import { HOME_TAB_ID } from "../../src/tabs/EditorTabs.ts";
import { FakeTreeCatalog } from "../helpers/assetTree.ts";
import {
  disposeSession,
  frameTargets,
  session,
  SESSION_RECORDS
} from "../helpers/studioSession.ts";

function savedTabs(
  storage: MemoryStorageAdapter
): unknown {
  return JSON.parse(storage.get(TABS_STORAGE_KEY) ?? "");
}

afterEach(disposeSession);

describe("StudioSession tab persistence", () => {
  test("restores the saved tabs in order and loads only the active one", async() => {
    const storage = new MemoryStorageAdapter();
    const first = session({ storage });
    await first.openAsset("map-1");
    await first.openAsset("model-1");
    await first.openAsset("map-2");
    first.tabs.move("map-2", 1);
    first.tabs.focus("model-1");
    disposeSession();

    const second = session({ storage });
    await second.restoreTabs();

    assert.deepEqual(second.tabs.ids(), ["map-2", "map-1", "model-1"]);
    assert.equal(second.tabs.active, "model-1");
    assert.deepEqual(frameTargets(), ["model-1"]);
  });

  test("reopens the Settings page and keeps it active across a reload", async() => {
    const storage = new MemoryStorageAdapter();
    const first = session({ storage });
    await first.openAsset("map-1");
    first.tabs.openPage(SETTINGS_TAB_ID);
    disposeSession();

    const second = session({ storage });
    await second.restoreTabs();

    assert.deepEqual(second.tabs.ids(), ["map-1"]);
    assert.deepEqual(second.tabs.openPages(), [SETTINGS_TAB_ID]);
    assert.equal(second.tabs.active, SETTINGS_TAB_ID);
    assert.deepEqual(frameTargets(), []);
  });

  test("restores up to the cap, skipping assets it cannot open", async() => {
    const storage = new MemoryStorageAdapter();
    storage.set(TABS_STORAGE_KEY, JSON.stringify({
      ids: ["missing", "texture-1", "map-1", "model-1", "map-2"],
      active: "missing"
    }));

    const studio = session({ storage, cap: 2 });
    await studio.restoreTabs();

    assert.deepEqual(frameTargets(), []);
    assert.deepEqual(savedTabs(storage), {
      ids: ["map-1", "model-1"],
      active: HOME_TAB_ID,
      pages: [],
      windows: []
    });
  });

  test("restores nothing from an unreadable save", async() => {
    const storage = new MemoryStorageAdapter();
    storage.set(TABS_STORAGE_KEY, "{\"ids\":[1]");

    const studio = session({ storage });
    await studio.restoreTabs();

    assert.deepEqual(studio.tabs.ids(), []);
    assert.equal(studio.tabs.active, HOME_TAB_ID);
  });

  test("forgets a tab whose asset is deleted", async() => {
    const catalog = new FakeTreeCatalog(SESSION_RECORDS);
    const storage = new MemoryStorageAdapter();
    const studio = session({ catalog, storage });
    await studio.openAsset("map-1");
    await studio.openAsset("model-1");

    catalog.byId.delete("map-1");
    catalog.change();

    assert.deepEqual(savedTabs(storage), {
      ids: ["model-1"],
      active: "model-1",
      pages: [],
      windows: []
    });
  });
});
