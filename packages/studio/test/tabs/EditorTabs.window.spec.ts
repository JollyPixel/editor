// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { parseLaunchMessage } from "@jolly-pixel/editor.host";

// Import Internal Dependencies
import {
  disposeHarness,
  harness,
  MAP_TAB,
  MODEL_TAB
} from "../helpers/editorTabs.ts";
import { postFrom } from "../helpers/editorFrames.ts";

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

function settle(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

describe("EditorTabs in their own window", () => {
  test("launches the editor in the window, and back in an iframe once it closes", async(t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    const popup = spyOpen(t);
    const { tabs, frames, findFrame, visibleFrames, tabStatus } = harness();
    await tabs.open(MAP_TAB);

    assert.equal(tabs.moveToWindow("map-1"), true);
    const opened = popup();
    const posted: unknown[] = [];
    Object.assign(opened, {
      postMessage: (message: unknown) => posted.push(message)
    });
    postFrom(opened, { type: "jolly-ready" });

    assert.equal(frames.querySelector("iframe"), null);
    assert.equal(tabs.inWindow("map-1"), true);
    assert.equal(tabStatus("map-1"), "busy");
    assert.equal(parseLaunchMessage(posted[0])?.target, "map-1");

    assert.equal(tabs.moveBack("map-1"), true);
    t.mock.timers.tick(500);
    await settle();

    assert.equal(tabs.inWindow("map-1"), false);
    assert.deepEqual(visibleFrames(), [findFrame("map-1").src]);
  });

  test("closes the window with its tab, and every window when the studio page goes away", async(t) => {
    const popup = spyOpen(t);
    const { tabs } = harness();
    await tabs.open(MAP_TAB);
    await tabs.open(MODEL_TAB);
    tabs.moveToWindow("map-1");
    const map = popup();
    tabs.moveToWindow("model-1");
    const model = popup();

    tabs.close("map-1");
    assert.deepEqual([map.closed, model.closed], [true, false]);

    window.dispatchEvent(new Event("pagehide"));
    assert.equal(model.closed, true);
  });

  test("reloads a tab in its own window in place", async(t) => {
    const popup = spyOpen(t);
    const { tabs, frames } = harness();
    await tabs.open(MAP_TAB);
    tabs.moveToWindow("map-1");
    const replace = t.mock.method(popup().location, "replace", () => undefined);

    assert.equal(tabs.reload("map-1"), true);

    assert.deepEqual(
      replace.mock.calls.map(({ arguments: [url] }) => url),
      [MAP_TAB.url]
    );
    assert.equal(popup().closed, false);
    assert.equal(frames.querySelector("iframe"), null);
  });

  test("stays in its iframe while unsaved or when the browser blocks the window", async(t) => {
    const open = t.mock.method(window, "open", () => null);
    const { tabs, findFrame } = harness();
    await tabs.open(MAP_TAB);

    tabs.markUnsaved("map-1", true);
    assert.equal(tabs.moveToWindow("map-1"), false);
    assert.equal(open.mock.callCount(), 0);

    tabs.markUnsaved("map-1", false);
    assert.equal(tabs.moveToWindow("map-1"), false);
    assert.equal(open.mock.callCount(), 1);
    assert.equal(findFrame("map-1").hidden, false);
    assert.equal(tabs.inWindow("map-1"), false);
  });
});
