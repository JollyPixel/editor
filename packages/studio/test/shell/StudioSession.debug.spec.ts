// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { BrowserState } from "../../src/browser/BrowserState.ts";
import type { PlayLogEntry } from "../../src/play/protocol.ts";
import { DEBUG_TAB_ID } from "../../src/shell/studioPages.ts";
import { tabItem } from "../helpers/editorTabs.ts";
import {
  FakeProject,
  postFromGame,
  start
} from "../helpers/studioPlay.ts";
import {
  disposeSession,
  session
} from "../helpers/studioSession.ts";

// CONSTANTS
const kError: PlayLogEntry = {
  level: "error",
  source: "uncaught",
  namespace: "",
  message: "boom",
  time: 0,
  frames: []
};

function playSession(
  preferences = new Preferences()
) {
  const storage = new MemoryStorageAdapter();
  const studio = session({
    storage,
    user: { preferences },
    play: {
      project: new FakeProject("scene-1")
    }
  });
  const { play } = studio;
  assert.ok(play !== null);

  return { studio, play, storage };
}

afterEach(() => {
  window.name = "";
  disposeSession();
});

describe("StudioSession debug tab", () => {
  test("Play opens and focuses the Debug tab, unsaved with the others", async(t) => {
    t.mock.method(window, "open", () => window);
    const { studio, play, storage } = playSession();
    await studio.openAsset("map-1");

    play.play("game");

    assert.deepEqual(studio.tabs.openPages(), [DEBUG_TAB_ID]);
    assert.equal(studio.tabs.active, DEBUG_TAB_ID);
    assert.deepEqual(new BrowserState(storage).tabs.pages, []);
  });

  test("keeps the scene that launched Play as the current scene while the Debug tab is active", async(t) => {
    t.mock.method(window, "open", () => window);
    const { studio, play } = playSession();
    await studio.openAsset("scene-1");

    play.play("scene");
    assert.equal(play.play("scene"), true);
    studio.tabs.focus("scene-1");
    studio.tabs.focus(DEBUG_TAB_ID);

    assert.equal(play.currentScene?.id, "scene-1");
  });

  test("marks the Debug tab failed while its log holds an error", (t) => {
    t.mock.method(window, "open", () => window);
    const { play } = playSession();
    play.play("game");

    play.log.append([kError]);
    assert.equal(tabItem(DEBUG_TAB_ID).status, "failed");
    play.log.clear();
    assert.equal(tabItem(DEBUG_TAB_ID).status, "idle");
  });

  test("clears the log on each game start only when the preference asks for it", () => {
    window.name = "jolly-play";
    for (const [clearDebugOnPlay, kinds] of [
      [false, ["entry", "run"]],
      [true, ["run"]]
    ] as const) {
      const { play } = playSession(new Preferences({
        overrides: [["studio-general", { clearDebugOnPlay }]]
      }));
      play.log.append([kError]);
      postFromGame(start("scene-1"));

      assert.deepEqual(play.log.rows.map((row) => row.kind), kinds);
      disposeSession();
    }
  });
});
