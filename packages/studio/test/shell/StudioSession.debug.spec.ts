// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import { Preferences } from "@jolly-pixel/preferences";
import { MemoryStorageAdapter } from "@jolly-pixel/ui";
import type { GameSection } from "@jolly-pixel/server";

// Import Internal Dependencies
import { BrowserState } from "../../src/browser/BrowserState.ts";
import { DEBUG_TAB_ID } from "../../src/shell/studioPages.ts";
import type { PlayLogEntry } from "../../src/play/protocol.ts";
import {
  disposeSession,
  FakeCatalog,
  MAP_RECORD,
  session
} from "../helpers/studioSession.ts";
import { sharedSections } from "../helpers/gameSettings.ts";

// CONSTANTS
const kSceneRecord: AssetRecordData = {
  id: "scene-1",
  kind: "scene",
  path: "levels/arena.scene.json"
};
const kError: PlayLogEntry = {
  level: "error",
  source: "uncaught",
  namespace: "",
  message: "boom",
  time: 0,
  frames: []
};

class FakeProject extends EventTarget {
  game: GameSection = {
    start: "scene-1"
  };
}

function playSession(
  preferences = new Preferences()
) {
  const storage = new MemoryStorageAdapter();
  const studio = session(
    new FakeCatalog([MAP_RECORD, kSceneRecord]),
    storage,
    undefined,
    {
      user: {
        identity: null,
        preferences,
        renewal: null,
        project: null,
        sharedSections: sharedSections()
      },
      play: {
        project: new FakeProject()
      }
    }
  );
  const play = studio.play;
  assert.ok(play !== null);

  return { studio, play, storage };
}

function debugItem(): Element | undefined {
  return [...document.querySelectorAll("jolly-tab")].find(
    (item) => Reflect.get(item, "value") === DEBUG_TAB_ID
  );
}

function postFromGame(
  data: unknown
): void {
  window.dispatchEvent(new MessageEvent("message", {
    data,
    origin: location.origin,
    source: window
  }));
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
    const replayed = play.play("scene");
    studio.tabs.focus("scene-1");
    studio.tabs.focus(DEBUG_TAB_ID);

    assert.deepEqual(
      [replayed, studio.tabs.active, play.currentScene?.id],
      [true, DEBUG_TAB_ID, "scene-1"]
    );
  });

  test("marks the Debug tab failed while its log holds an error", (t) => {
    t.mock.method(window, "open", () => window);
    const { play } = playSession();
    play.play("game");

    play.log.append([kError]);
    const failed = Reflect.get(debugItem() ?? {}, "status");
    play.log.clear();

    assert.deepEqual([failed, Reflect.get(debugItem() ?? {}, "status")], ["failed", "idle"]);
  });

  test("clears the log on each game start only when the preference asks for it", () => {
    window.name = "jolly-play";
    const kept = playSession();
    kept.play.log.append([kError]);
    postFromGame({ type: "jolly-play-start", scene: "scene-1", time: 0 });
    const keptRows = kept.play.log.rows.length;
    disposeSession();

    const cleared = playSession(new Preferences({
      overrides: [["studio-general", { clearDebugOnPlay: true }]]
    }));
    cleared.play.log.append([kError]);
    postFromGame({ type: "jolly-play-start", scene: "scene-1", time: 0 });

    assert.equal(keptRows, 2);
    assert.deepEqual(cleared.play.log.rows.map((row) => row.kind), ["run"]);
  });
});
