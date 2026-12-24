// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  HOME_TAB_ID,
  type ShellPage
} from "../../src/tabs/EditorTabs.ts";
import {
  disposeHarness,
  harness,
  MAP_TAB,
  MODEL_TAB,
  OTHER_TAB,
  PAGE_ID,
  tabItem
} from "../helpers/editorTabs.ts";

afterEach(disposeHarness);

describe("EditorTabs pages", () => {
  test("opens a shell page once, behind a closable tab that hides home and frames", async() => {
    const { tabs, home, page, items, shown } = harness();
    await tabs.open(MAP_TAB);

    assert.equal(tabs.openPage(PAGE_ID), true);
    tabs.focus("map-1");
    assert.equal(tabs.openPage(PAGE_ID), true);
    assert.equal(tabs.openPage("unknown"), false);

    assert.deepEqual(items(), [HOME_TAB_ID, "map-1", PAGE_ID]);
    assert.equal(tabItem(PAGE_ID).closable, true);
    assert.equal(tabs.active, PAGE_ID);
    assert.deepEqual([page.hidden, home.hidden, shown()], [false, true, []]);
    assert.deepEqual(tabs.ids(), ["map-1"]);
  });

  test("closing the active tab returns to the tab activated before it, page or editor", async() => {
    const { tabs, page, items, shown } = harness();
    await tabs.open(MAP_TAB);
    tabs.openPage(PAGE_ID);
    await tabs.open(MODEL_TAB);

    tabs.close("model-1");
    assert.equal(tabs.active, PAGE_ID);
    assert.deepEqual([page.hidden, shown()], [false, []]);

    assert.equal(tabs.close(PAGE_ID), true);
    assert.equal(tabs.active, "map-1");
    assert.equal(page.hidden, true);
    assert.deepEqual(items(), [HOME_TAB_ID, "map-1"]);
    assert.deepEqual([tabs.focus(PAGE_ID), tabs.close(PAGE_ID)], [false, false]);
  });

  test("opens a shell page without focus when asked, leaving the active tab shown", async() => {
    let changes = 0;
    const { tabs, page } = harness({
      onChange: () => changes++
    });
    await tabs.open(MAP_TAB);
    changes = 0;

    assert.equal(tabs.openPage(PAGE_ID, { focus: false }), true);

    assert.deepEqual([tabs.active, page.hidden, changes], ["map-1", true, 1]);
    assert.deepEqual(tabs.openPages(), [PAGE_ID]);
  });

  test("leaves the open pages not restored out of the restorable pages", () => {
    const { tabs } = harness({
      pages: [{ id: PAGE_ID }, { id: "debug", restored: false }].map((page): ShellPage => {
        return {
          ...page,
          label: page.id,
          icon: "settings",
          element: document.createElement("section")
        };
      })
    });

    tabs.openPage(PAGE_ID);
    tabs.openPage("debug");

    assert.deepEqual(tabs.openPages(), [PAGE_ID, "debug"]);
    assert.deepEqual(tabs.restorablePages(), [PAGE_ID]);
  });

  test("marks a shell page failed, and only a shell page", async() => {
    const { tabs } = harness();
    await tabs.open(MAP_TAB);
    tabs.openPage(PAGE_ID);

    for (const [failed, status] of [[true, "failed"], [false, "idle"]] as const) {
      assert.equal(tabs.markPageFailed(PAGE_ID, failed), true);
      assert.equal(tabItem(PAGE_ID).status, status);
    }
    assert.equal(tabs.markPageFailed("map-1", true), false);
    assert.equal(tabs.markPageFailed(HOME_TAB_ID, true), false);
  });
});

describe("EditorTabs cap", () => {
  test("counts neither home nor shell pages", async() => {
    const { tabs, items } = harness({ cap: 1 });
    tabs.openPage(PAGE_ID);

    assert.equal(await tabs.open(MAP_TAB), true);

    assert.deepEqual(items(), [HOME_TAB_ID, PAGE_ID, "map-1"]);
  });

  test("evicts the least recently activated tab, unless declined or told not to", async() => {
    const asked: Array<[string, boolean]> = [];
    const answers = [Promise.resolve(false), true];
    const { tabs, items } = harness({
      cap: 2,
      confirmEvict: (tab, unsaved) => {
        asked.push([tab.id, unsaved]);

        return answers.shift() ?? true;
      }
    });
    await tabs.open(MAP_TAB);
    await tabs.open(MODEL_TAB);
    tabs.markUnsaved("model-1", true);
    tabs.focus("map-1");

    assert.equal(await tabs.open(OTHER_TAB), false);
    assert.deepEqual(items(), [HOME_TAB_ID, "map-1", "model-1"]);
    assert.equal(tabs.active, "map-1");
    assert.equal(await tabs.open(OTHER_TAB), true);
    assert.deepEqual(items(), [HOME_TAB_ID, "map-1", "map-2"]);
    assert.equal(tabs.active, "map-2");
    assert.equal(await tabs.open(MODEL_TAB, { evicts: false }), true);
    assert.deepEqual(tabs.ids(), ["map-1", "map-2", "model-1"]);
    assert.deepEqual(asked, [["model-1", true], ["model-1", true]]);
  });

  test("concurrent opens during an eviction stay within the cap", async() => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    const { tabs, items } = harness({
      cap: 1,
      confirmEvict: () => promise
    });
    await tabs.open(MAP_TAB);

    const opens = [tabs.open(MODEL_TAB), tabs.open(MODEL_TAB)];
    resolve(true);

    assert.deepEqual(await Promise.all(opens), [true, true]);
    assert.deepEqual(items(), [HOME_TAB_ID, "model-1"]);
  });
});
