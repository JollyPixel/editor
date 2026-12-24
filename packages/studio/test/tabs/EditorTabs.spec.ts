// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import { HOME_TAB_ID } from "../../src/tabs/EditorTabs.ts";
import { frame } from "../helpers/editorFrames.ts";
import {
  disposeHarness,
  harness,
  MAP_TAB,
  MODEL_TAB,
  OTHER_TAB,
  tabItem
} from "../helpers/editorTabs.ts";

afterEach(disposeHarness);

describe("EditorTabs", () => {
  test("starts on the home tab it was given, which cannot close or move", () => {
    const { tabs, strip, home, homeTab } = harness();

    assert.equal(tabs.close(HOME_TAB_ID), false);
    assert.equal(tabs.move(HOME_TAB_ID, 2), false);
    assert.equal(strip.firstElementChild, homeTab);
    assert.deepEqual([tabs.active, strip.value], [HOME_TAB_ID, HOME_TAB_ID]);
    assert.equal(home.hidden, false);
    assert.deepEqual(tabs.ids(), []);
  });

  test("opens a tab with its frame, and focuses it instead of opening it twice", async() => {
    const { tabs, strip, home, items, loaded, shown } = harness();

    assert.equal(await tabs.open(MAP_TAB), true);
    assert.deepEqual([tabs.active, strip.value], ["map-1", "map-1"]);
    assert.ok(frame().src.endsWith(MAP_TAB.url));
    assert.equal(frame().title, MAP_TAB.label);
    assert.equal(home.hidden, true);
    await tabs.open(MODEL_TAB);
    assert.deepEqual(shown(), ["model-1"]);
    assert.equal(await tabs.open(MAP_TAB), true);

    assert.deepEqual(items(), [HOME_TAB_ID, "map-1", "model-1"]);
    assert.equal(tabs.active, "map-1");
    assert.deepEqual([loaded(), shown()], [["map-1", "model-1"], ["map-1"]]);
  });

  test("opens a tab in the background without loading its frame", async() => {
    const { tabs, items, loaded, shown } = harness();
    await tabs.open(MAP_TAB);

    assert.equal(await tabs.open(MODEL_TAB, { focus: false }), true);

    assert.deepEqual(items(), [HOME_TAB_ID, "map-1", "model-1"]);
    assert.equal(tabs.active, "map-1");
    assert.deepEqual(loaded(), ["map-1"]);
    tabs.focus("model-1");
    assert.deepEqual(shown(), ["model-1"]);
  });

  test("closing the active tab returns to the one activated before it, home included", async() => {
    const { tabs, strip, home, items, loaded } = harness();
    await tabs.open(MAP_TAB);
    await tabs.open(MODEL_TAB);
    await tabs.open(OTHER_TAB);
    tabs.focus("model-1");

    assert.equal(tabs.close("model-1"), true);
    assert.equal(tabs.close("model-1"), false);
    assert.equal(tabs.active, "map-2");
    assert.deepEqual(items(), [HOME_TAB_ID, "map-1", "map-2"]);
    assert.deepEqual(loaded(), ["map-1", "map-2"]);

    tabs.close("map-1");
    assert.deepEqual([tabs.active, strip.value], ["map-2", "map-2"]);

    tabs.focus(HOME_TAB_ID);
    await tabs.open(MODEL_TAB);
    tabs.close("model-1");
    assert.equal(tabs.active, HOME_TAB_ID);
    assert.deepEqual(tabs.ids(), ["map-2"]);

    tabs.focus("map-2");
    tabs.close("map-2");
    assert.deepEqual([tabs.active, strip.value], [HOME_TAB_ID, HOME_TAB_ID]);
    assert.equal(home.hidden, false);
    assert.equal(tabs.size, 0);
  });

  test("focusing home hides every frame and keeps them open", async() => {
    const { tabs, home, loaded, shown } = harness();
    await tabs.open(MAP_TAB);

    assert.equal(tabs.focus(HOME_TAB_ID), true);

    assert.equal(home.hidden, false);
    assert.deepEqual([loaded(), shown()], [["map-1"], []]);
  });

  test("follows the strip's change, reorder and close events, home staying first", async() => {
    const { tabs, items, emit } = harness();
    await tabs.open(MAP_TAB);
    await tabs.open(MODEL_TAB);
    await tabs.open(OTHER_TAB);

    emit("jolly-tab-change", { value: "map-1" });
    assert.equal(tabs.active, "map-1");
    emit("jolly-tab-reorder", { value: "map-2", index: 1 });
    assert.deepEqual(items(), [HOME_TAB_ID, "map-2", "map-1", "model-1"]);
    assert.deepEqual(tabs.ids(), ["map-2", "map-1", "model-1"]);
    assert.equal(tabs.move("map-2", 3), true);
    assert.equal(tabs.move("map-1", 0), true);
    assert.deepEqual(items(), [HOME_TAB_ID, "map-1", "model-1", "map-2"]);
    emit("jolly-tab-close", { value: "map-1" });
    assert.deepEqual(tabs.ids(), ["model-1", "map-2"]);
  });

  test("shows a tab's icon and tooltip, and relabels it", async() => {
    const { tabs } = harness();
    const tab = {
      ...MAP_TAB,
      icon: "kind:voxelmap",
      tooltip: "maps/overworld.voxelmap.json"
    } as const;
    const title = {
      label: "renamed",
      tooltip: "maps/renamed.voxelmap.json"
    };
    await tabs.open(tab);
    await tabs.open(MODEL_TAB);
    const item = tabItem("map-1");

    assert.deepEqual([item.icon, item.tooltip], [tab.icon, tab.tooltip]);
    assert.equal(tabItem("model-1").tooltip, "");
    assert.equal(tabs.relabel("map-1", title), true);
    assert.equal(tabs.relabel("missing", title), false);
    assert.deepEqual([item.label, item.tooltip], [title.label, title.tooltip]);
    assert.equal(frame().title, "renamed");
    assert.deepEqual(tabs.list(), [{ ...tab, ...title }, MODEL_TAB]);
    tabs.relabel("map-1", { label: "plain" });
    assert.equal(item.tooltip, "");
  });

  test("reloads the active frame and defers an inactive one", async() => {
    const { tabs, loaded, shown } = harness();
    await tabs.open(MAP_TAB);
    await tabs.open(MODEL_TAB);
    const model = document.querySelector("iframe[src*='model-1']");

    assert.equal(tabs.reload("model-1"), true);
    assert.equal(tabs.reload("map-1"), true);
    assert.equal(tabs.reload("missing"), false);

    assert.deepEqual([loaded(), shown()], [["model-1"], ["model-1"]]);
    assert.notEqual(frame(), model);
    tabs.focus("map-1");
    assert.deepEqual(shown(), ["map-1"]);
  });

  test("asks before the strip closes a tab marked unsaved", async() => {
    const answers = [false, true];
    const asked: string[] = [];
    const { tabs, emit } = harness({
      confirmClose: async(tab) => {
        asked.push(tab.id);

        return answers.shift() ?? true;
      }
    });
    await tabs.open(MAP_TAB);
    await tabs.open(MODEL_TAB);
    tabs.markUnsaved("map-1", true);

    for (const [value, left] of [
      ["map-1", ["map-1", "model-1"]],
      ["map-1", ["model-1"]],
      ["model-1", []]
    ] as const) {
      emit("jolly-tab-close", { value });
      await setImmediate();
      assert.deepEqual(tabs.ids(), left);
    }
    assert.deepEqual(asked, ["map-1", "map-1"]);
  });

  test("reports each open, focus, move and close, and nothing once disposed", async() => {
    let changes = 0;
    const { tabs, items, loaded, emit } = harness({
      onChange: () => changes++
    });

    await tabs.open(MAP_TAB);
    await tabs.open(MODEL_TAB, { focus: false });
    tabs.focus(HOME_TAB_ID);
    tabs.move("model-1", 1);
    tabs.close("map-1");
    tabs.relabel("model-1", { label: "renamed" });
    assert.equal(changes, 5);

    tabs.focus("model-1");
    changes = 0;
    tabs.dispose();
    emit("jolly-tab-change", { value: HOME_TAB_ID });
    assert.equal(changes, 0);
    assert.deepEqual([tabs.size, items(), loaded()], [0, [], []]);
    assert.equal(tabs.active, HOME_TAB_ID);
  });
});

describe("EditorTabs status", () => {
  test("is busy from the frame's creation until its editor is ready", async() => {
    const { tabs } = harness();
    function statuses(): string[] {
      return ["map-1", "model-1"].map((id) => tabItem(id).status);
    }

    await tabs.open(MAP_TAB);
    await tabs.open(MODEL_TAB, { focus: false });
    assert.deepEqual(statuses(), ["busy", "idle"]);
    tabs.markState("map-1", "ready");
    tabs.focus("model-1");
    tabs.focus("map-1");
    assert.deepEqual(statuses(), ["idle", "busy"]);
    tabs.markState("model-1", "failed");
    assert.deepEqual(statuses(), ["idle", "failed"]);
    tabs.reload("model-1");
    tabs.reload("map-1");
    assert.deepEqual(statuses(), ["busy", "idle"]);
  });

  test("untilIdle waits until no tab is busy", async() => {
    const { tabs } = harness();
    await tabs.untilIdle();
    await tabs.open(MAP_TAB);
    await tabs.open(MODEL_TAB);
    let idle = false;
    void tabs.untilIdle().then(() => {
      idle = true;
    });

    tabs.markState("map-1", "ready");
    await Promise.resolve();
    assert.equal(idle, false);
    tabs.close("model-1");
    await Promise.resolve();
    assert.equal(idle, true);
  });
});
