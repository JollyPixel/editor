// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { HOME_TAB_ID } from "../../src/tabs/EditorTabs.ts";
import {
  disposeHarness,
  harness,
  MAP_TAB,
  MODEL_TAB,
  PAGE_ID
} from "../helpers/editorTabs.ts";

afterEach(disposeHarness);

describe("EditorTabs pages", () => {
  test("opens a shell page once, behind a closable tab that hides home and frames", async() => {
    const { tabs, strip, home, page, itemValues, visibleFrames } = harness();
    await tabs.open(MAP_TAB);

    assert.equal(tabs.openPage(PAGE_ID), true);
    tabs.focus("map-1");
    assert.equal(tabs.openPage(PAGE_ID), true);

    const item = strip.lastElementChild;
    assert.ok(item);
    assert.deepEqual(itemValues(), [HOME_TAB_ID, "map-1", PAGE_ID]);
    assert.equal(Reflect.get(item, "closable"), true);
    assert.equal(tabs.active, PAGE_ID);
    assert.equal(page.hidden, false);
    assert.equal(home.hidden, true);
    assert.deepEqual(visibleFrames(), []);
    assert.deepEqual(tabs.ids(), ["map-1"]);
    assert.equal(tabs.openPage("unknown"), false);
  });

  test("closing the active shell page returns to the last editor tab", async() => {
    const { tabs, page, itemValues } = harness();
    await tabs.open(MAP_TAB);
    tabs.openPage(PAGE_ID);

    assert.equal(tabs.close(PAGE_ID), true);

    assert.deepEqual(itemValues(), [HOME_TAB_ID, "map-1"]);
    assert.equal(tabs.active, "map-1");
    assert.equal(page.hidden, true);
    assert.equal(tabs.focus(PAGE_ID), false);
    assert.equal(tabs.close(PAGE_ID), false);
  });

  test("closing the active tab returns to the tab activated before it, page or editor", async() => {
    const { tabs, page, visibleFrames } = harness();
    await tabs.open(MAP_TAB);
    tabs.openPage(PAGE_ID);
    await tabs.open(MODEL_TAB);

    tabs.close("model-1");

    assert.equal(tabs.active, PAGE_ID);
    assert.equal(page.hidden, false);
    assert.deepEqual(visibleFrames(), []);

    tabs.close(PAGE_ID);

    assert.equal(tabs.active, "map-1");
    assert.equal(page.hidden, true);
  });

  test("opens a shell page without focus when asked, leaving the active tab shown", async() => {
    let changes = 0;
    const { tabs, page, itemValues } = harness({
      onChange: () => changes++
    });
    await tabs.open(MAP_TAB);
    const before = changes;

    assert.equal(tabs.openPage(PAGE_ID, { focus: false }), true);

    assert.deepEqual(itemValues(), [HOME_TAB_ID, "map-1", PAGE_ID]);
    assert.equal(tabs.active, "map-1");
    assert.equal(page.hidden, true);
    assert.deepEqual(tabs.openPages(), [PAGE_ID]);
    assert.equal(changes, before + 1);
  });

  test("leaves the open pages not restored out of the restorable pages", () => {
    const debug = document.createElement("section");
    const { tabs } = harness({
      pages: [
        {
          id: PAGE_ID,
          label: "Settings",
          icon: "settings",
          element: document.createElement("section")
        },
        {
          id: "debug",
          label: "Debug",
          icon: "bug",
          element: debug,
          restored: false
        }
      ]
    });

    tabs.openPage(PAGE_ID);
    tabs.openPage("debug");

    assert.deepEqual(tabs.openPages(), [PAGE_ID, "debug"]);
    assert.deepEqual(tabs.restorablePages(), [PAGE_ID]);
  });

  test("marks a shell page failed, and only a shell page", async() => {
    const { tabs, strip } = harness();
    await tabs.open(MAP_TAB);
    tabs.openPage(PAGE_ID, { focus: false });
    const item = strip.lastElementChild;

    assert.equal(tabs.markPageFailed(PAGE_ID, true), true);
    const failed = Reflect.get(item ?? {}, "status");
    assert.equal(tabs.markPageFailed(PAGE_ID, false), true);

    assert.deepEqual([failed, Reflect.get(item ?? {}, "status")], ["failed", "idle"]);
    assert.equal(tabs.markPageFailed("map-1", true), false);
    assert.equal(tabs.markPageFailed(HOME_TAB_ID, true), false);
  });
});
