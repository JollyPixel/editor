// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import type { GameSection } from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  PLAY_CHANGE,
  PLAY_LAUNCH,
  StudioPlay,
  type StudioPlayOptions
} from "../../src/play/StudioPlay.ts";
import { GAME_CHANGE } from "../../src/project/StudioProjectSettings.ts";
import {
  PlayLog,
  type PlayLogRow
} from "../../src/play/PlayLog.ts";

// CONSTANTS
const kRecords = new Map<string, AssetRecordData>([
  ["arena", { id: "arena", kind: "scene", path: "levels/arena.scene.json" }],
  ["menu", { id: "menu", kind: "scene", path: "menu.scene.json" }],
  ["grass", { id: "grass", kind: "texture", path: "grass.png" }]
]);

class FakeProject extends EventTarget {
  game: GameSection;

  constructor(
    start: string | null
  ) {
    super();
    this.game = { start };
  }
}

interface PlayProbe {
  readonly play: StudioPlay;
  readonly project: FakeProject;
  readonly opened: string[];
}

function studioPlay(
  options: Partial<StudioPlayOptions> & {
    start?: string | null;
    active?: string | null;
  } = {}
): PlayProbe {
  const opened: string[] = [];
  const project = new FakeProject(options.start ?? null);
  const play = new StudioPlay({
    catalog: {
      record: (id) => kRecords.get(id)
    },
    project,
    activeAsset: () => options.active ?? null,
    log: options.log ?? new PlayLog(),
    query: options.query,
    stats: options.stats,
    baseUrl: "http://localhost/studio/",
    open: (url, target) => {
      opened.push(`${target} ${url.href}`);

      return options.open?.(url, target) ?? null;
    }
  });

  return {
    play,
    project,
    opened
  };
}

function start(
  scene: string
) {
  return {
    type: "jolly-play-start",
    scene,
    time: 0
  };
}

function logs(
  message: string
) {
  return {
    type: "jolly-play-logs",
    entries: [
      {
        level: "error",
        source: "uncaught",
        namespace: "",
        message,
        time: 0,
        frames: []
      }
    ]
  };
}

function postFromGame(
  data: unknown
): void {
  window.dispatchEvent(new MessageEvent("message", {
    data,
    source: window
  }));
}

function describeRow(
  row: PlayLogRow
): string {
  return row.kind === "run" ?
    `run ${row.scene}` :
    `${row.entry.level} ${row.entry.message}`;
}

describe("StudioPlay", () => {
  test("plays the default scene, else the scene of the active tab", () => {
    const withDefault = studioPlay({ start: "arena", active: "menu" });
    const withoutDefault = studioPlay({ active: "menu" });

    withDefault.play.play("game");
    withoutDefault.play.play("game");

    assert.deepStrictEqual(withDefault.opened, [
      "jolly-play http://localhost/studio/play/?start=arena"
    ]);
    assert.deepStrictEqual(withoutDefault.opened, [
      "jolly-play http://localhost/studio/play/?start=menu"
    ]);
    withDefault.play.dispose();
    withoutDefault.play.dispose();
  });

  test("opens an offline game with the offline project in the play URL", () => {
    const offline = studioPlay({ start: "arena", query: { offline: "studio" } });

    offline.play.play("game");

    assert.deepStrictEqual(offline.opened, [
      "jolly-play http://localhost/studio/play/?start=arena&offline=studio"
    ]);
    offline.play.dispose();
  });

  test("asks the game window for the performance HUD while the setting is on", () => {
    let stats = true;
    const probe = studioPlay({ start: "arena", stats: () => stats });

    probe.play.play("game");
    stats = false;
    probe.play.play("game");

    assert.deepStrictEqual(probe.opened, [
      "jolly-play http://localhost/studio/play/?start=arena&stats=",
      "jolly-play http://localhost/studio/play/?start=arena"
    ]);
    probe.play.dispose();
  });

  test("plays the current scene only from a scene tab", () => {
    const fromScene = studioPlay({ start: "arena", active: "menu" });
    const fromTexture = studioPlay({ start: "arena", active: "grass" });

    assert.strictEqual(fromScene.play.play("scene"), true);
    assert.strictEqual(fromTexture.play.play("scene"), false);

    assert.deepStrictEqual(fromScene.opened, [
      "jolly-play http://localhost/studio/play/?start=menu"
    ]);
    assert.deepStrictEqual(fromTexture.opened, []);
    fromScene.play.dispose();
    fromTexture.play.dispose();
  });

  test("ignores a default scene that is gone or not a scene", () => {
    const { play, opened } = studioPlay({ start: "grass" });

    assert.strictEqual(play.defaultScene, null);
    assert.strictEqual(play.play("game"), false);
    assert.deepStrictEqual(opened, []);
    play.dispose();
  });

  test("announces a change when the default scene changes", () => {
    const { play, project } = studioPlay();
    let changes = 0;
    play.addEventListener(PLAY_CHANGE, () => changes++);

    project.game = { start: "arena" };
    project.dispatchEvent(new Event(GAME_CHANGE));
    play.dispose();
    project.dispatchEvent(new Event(GAME_CHANGE));

    assert.strictEqual(changes, 1);
    assert.strictEqual(play.defaultScene?.id, "arena");
  });

  test("announces a launch each time the game window opens", () => {
    let blocked = false;
    const { play, opened } = studioPlay({
      start: "arena",
      open: () => (blocked ? null : window)
    });
    const launches: number[] = [];
    play.addEventListener(PLAY_LAUNCH, () => launches.push(opened.length));

    play.play("game");
    play.play("scene");
    play.play("game");
    blocked = true;
    play.play("game");

    assert.deepStrictEqual(launches, [1, 2]);
    play.dispose();
  });

  test("logs the runs and messages of the game window it opened, and no other", () => {
    const { play } = studioPlay({
      start: "arena",
      open: () => window
    });

    window.dispatchEvent(new MessageEvent("message", { data: logs("stray") }));
    play.play("game");
    postFromGame(start("arena"));
    postFromGame(logs("boom"));
    play.dispose();
    postFromGame(logs("after dispose"));

    assert.deepStrictEqual(play.log.rows.map(describeRow), [
      "run levels/arena.scene.json",
      "error boom"
    ]);
  });

  test("logs the messages of a game window opened before the studio reloaded", (t) => {
    const { play } = studioPlay({ start: "arena" });
    t.after(() => {
      window.name = "";
      play.dispose();
    });
    window.name = "jolly-play";

    window.dispatchEvent(new MessageEvent("message", {
      data: logs("boom"),
      origin: location.origin,
      source: window
    }));

    assert.deepStrictEqual(play.log.rows.map(describeRow), ["error boom"]);
  });

  test("starts a run in its log each time a game starts, which may clear the runs before", (t) => {
    let clears = false;
    const { play } = studioPlay({
      start: "arena",
      open: () => window,
      log: new PlayLog({ clearsOnStart: () => clears })
    });
    t.after(() => play.dispose());
    play.play("game");

    postFromGame(start("arena"));
    postFromGame(logs("first"));
    postFromGame(start("gone"));
    const kept = play.log.rows.map(describeRow);
    clears = true;
    postFromGame(start("arena"));

    assert.deepStrictEqual(kept, [
      "run levels/arena.scene.json",
      "error first",
      "run gone"
    ]);
    assert.deepStrictEqual(play.log.rows.map(describeRow), [
      "run levels/arena.scene.json"
    ]);
  });
});
