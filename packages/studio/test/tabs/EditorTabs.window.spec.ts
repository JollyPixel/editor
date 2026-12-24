// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { parseLaunchMessage } from "@jolly-pixel/editor.host";

// Import Internal Dependencies
import { TabMenu } from "../../src/tabs/TabMenu.ts";
import {
  postFrom,
  recordPosts
} from "../helpers/editorFrames.ts";
import {
  disposeHarness,
  harness,
  MAP_TAB,
  MODEL_TAB,
  tabItem
} from "../helpers/editorTabs.ts";

afterEach(disposeHarness);

function spyOpen(
  t: TestContext
): () => Window {
  const open = t.mock.method(window, "open");

  return () => {
    const popup = open.mock.calls.at(-1)?.result;
    assert.ok(popup);

    return popup;
  };
}

function button(): [action: string, label: string, detached: boolean] {
  const { action, actionLabel, detached } = tabItem("map-1");

  return [action, actionLabel, detached];
}

describe("EditorTabs in their own window", () => {
  test("launches the editor in the window, and back in an iframe once it closes", async(t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    const popup = spyOpen(t);
    const { tabs, loaded, shown } = harness();
    await tabs.open(MAP_TAB);
    assert.deepEqual(button(), ["pop-out", "Open in new window", false]);

    assert.equal(tabs.toggleWindow("map-1"), "moved");
    const posted = recordPosts(popup());
    postFrom(popup(), { type: "jolly-ready" });

    assert.deepEqual(loaded(), []);
    assert.equal(tabs.inWindow("map-1"), true);
    assert.equal(tabItem("map-1").status, "busy");
    assert.deepEqual(button(), ["pop-in", "Move back to the studio", true]);
    assert.equal(parseLaunchMessage(posted[0])?.target, "map-1");

    assert.equal(tabs.moveBack("map-1"), true);
    t.mock.timers.tick(500);
    await setImmediate();
    assert.equal(tabs.inWindow("map-1"), false);
    assert.deepEqual(button(), ["pop-out", "Open in new window", false]);
    assert.deepEqual(shown(), ["map-1"]);
  });

  test("closes the window with its tab, and every window when the studio page goes away", async(t) => {
    const popup = spyOpen(t);
    const { tabs } = harness();
    await tabs.open(MAP_TAB);
    await tabs.open(MODEL_TAB);
    tabs.toggleWindow("map-1");
    const map = popup();
    tabs.toggleWindow("model-1");
    const model = popup();

    tabs.close("map-1");
    assert.deepEqual([map.closed, model.closed], [true, false]);
    window.dispatchEvent(new Event("pagehide"));
    assert.equal(model.closed, true);
  });

  test("reloads a tab in its own window in place", async(t) => {
    const popup = spyOpen(t);
    const { tabs, loaded } = harness();
    await tabs.open(MAP_TAB);
    tabs.toggleWindow("map-1");
    const replace = t.mock.method(popup().location, "replace", () => undefined);

    assert.equal(tabs.reload("map-1"), true);

    assert.deepEqual(replace.mock.calls.map((call) => call.arguments), [[MAP_TAB.url]]);
    assert.equal(popup().closed, false);
    assert.deepEqual(loaded(), []);
  });

  test("opens the window where a tab was dropped, and focuses it when asked again", async(t) => {
    const open = t.mock.method(window, "open");
    const { tabs } = harness();
    await tabs.open(MAP_TAB);
    const at = {
      screenX: 900,
      screenY: 300
    };

    assert.equal(tabs.openInWindow(MAP_TAB, at), "moved");
    assert.equal(tabs.openInWindow(MAP_TAB, at), "focused");
    assert.equal(open.mock.callCount(), 1);
    assert.match(String(open.mock.calls[0]?.arguments[2]), /,left=780,top=288$/);
  });

  test("adds a tab opened straight in a window only once the window opened", (t) => {
    const open = t.mock.method(window, "open", () => null);
    const { tabs } = harness();

    assert.equal(tabs.openInWindow(MAP_TAB), "blocked");
    assert.deepEqual(tabs.ids(), []);
    open.mock.restore();
    spyOpen(t);
    assert.equal(tabs.openInWindow(MAP_TAB), "moved");
    assert.deepEqual(tabs.windowIds(), ["map-1"]);
    assert.equal(tabItem("map-1").detachable, true);
  });

  test("stays in its iframe while unsaved or when the browser blocks the window", async(t) => {
    const open = t.mock.method(window, "open", () => null);
    const { tabs, shown } = harness();
    await tabs.open(MAP_TAB);

    tabs.markUnsaved("map-1", true);
    assert.equal(tabs.toggleWindow("map-1"), "unsaved");
    assert.equal(open.mock.callCount(), 0);
    tabs.markUnsaved("map-1", false);
    assert.equal(tabs.toggleWindow("map-1"), "blocked");
    assert.equal(open.mock.callCount(), 1);
    assert.deepEqual(shown(), ["map-1"]);
    assert.equal(tabs.inWindow("map-1"), false);
    assert.equal(tabs.toggleWindow("missing-1"), "missing");
  });
});

describe("TabMenu", () => {
  test("offers the move a tab can make and toggles its window", () => {
    for (const [inWindow, label, icon] of [
      [false, "Open in new window", "pop-out"],
      [true, "Move back to the studio", "pop-in"]
    ] as const) {
      let toggles = 0;
      const menu = new TabMenu(inWindow, () => toggles++);
      const [entry] = menu.entries;
      assert.ok(entry !== "separator");

      menu.run(entry.id);
      menu.run("unknown");

      assert.deepEqual([entry.label, entry.icon, toggles], [label, icon, 1]);
    }
  });
});
