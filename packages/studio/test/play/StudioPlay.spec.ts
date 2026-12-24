// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PLAY_CHANGE,
  PLAY_LAUNCH
} from "../../src/play/StudioPlay.ts";
import { GAME_CHANGE } from "../../src/project/StudioProjectSettings.ts";
import { PlayLog } from "../../src/play/PlayLog.ts";
import {
  describeRow,
  logs,
  postFromGame,
  start,
  studioPlay
} from "../helpers/studioPlay.ts";

describe("StudioPlay", () => {
  test("opens the default scene or the active one, on the offline project if any", () => {
    for (const [options, scope, query] of [
      [{ active: "menu" }, "game", "?start=arena"],
      [{ active: "menu" }, "scene", "?start=menu"],
      [{ active: "menu", start: null }, "game", "?start=menu"],
      [{ query: { offline: "studio" } }, "game", "?start=arena&offline=studio"],
      [{ active: "grass" }, "scene", null],
      [{ start: "grass" }, "game", null]
    ] as const) {
      using probe = studioPlay(options);

      assert.equal(probe.play.play(scope), query !== null);
      assert.deepEqual(probe.opened, query === null ? [] : [`jolly-play /studio/play/${query}`]);
    }
  });

  test("asks the game window for the profiler, and for the HUD while the setting is on", () => {
    let stats = true;
    using probe = studioPlay({ stats: () => stats });

    probe.play.play("game");
    stats = false;
    probe.play.play("game");
    probe.play.play("game", { profile: true });

    assert.deepEqual(probe.opened, [
      "jolly-play /studio/play/?start=arena&stats=",
      "jolly-play /studio/play/?start=arena",
      "jolly-play /studio/play/?start=arena&profile="
    ]);
  });

  test("announces a change when the default scene changes, until disposed", () => {
    const { play, project } = studioPlay({ start: "grass" });
    let changes = 0;
    play.addEventListener(PLAY_CHANGE, () => changes++);
    assert.deepEqual([play.defaultScene], [null]);

    project.game = { start: "arena" };
    project.dispatchEvent(new Event(GAME_CHANGE));
    play.dispose();
    project.dispatchEvent(new Event(GAME_CHANGE));

    assert.equal(changes, 1);
    assert.equal(play.defaultScene?.id, "arena");
  });

  test("announces a launch each time the game window opens", () => {
    let blocked = false;
    using probe = studioPlay({
      open: () => (blocked ? null : window)
    });
    const { play, opened } = probe;
    const launches: number[] = [];
    play.addEventListener(PLAY_LAUNCH, () => launches.push(opened.length));

    play.play("game");
    play.play("scene");
    play.play("game");
    blocked = true;
    play.play("game");

    assert.deepEqual(launches, [1, 2]);
  });

  test("logs the runs and messages of the game window it opened, and no other", () => {
    let clears = false;
    const { play } = studioPlay({
      open: () => window,
      log: new PlayLog({ clearsOnStart: () => clears })
    });
    function rows(): string[] {
      return play.log.rows.map(describeRow);
    }

    postFromGame(logs("too early"));
    play.play("game");
    postFromGame(logs("stray"), null);
    postFromGame(start("arena"));
    postFromGame(logs("boom"));
    postFromGame(start("gone"));
    assert.deepEqual(rows(), [
      "run levels/arena.scene.json",
      "error boom ×1",
      "run gone"
    ]);

    clears = true;
    postFromGame(start("arena"));
    play.dispose();
    postFromGame(logs("after dispose"));
    assert.deepEqual(rows(), ["run levels/arena.scene.json"]);
  });

  test("logs the messages of a game window opened before the studio reloaded", (t) => {
    using probe = studioPlay();
    t.after(() => {
      window.name = "";
    });

    window.name = "jolly-play";
    postFromGame(logs("boom"));

    assert.deepEqual(probe.play.log.rows.map(describeRow), ["error boom ×1"]);
  });
});
