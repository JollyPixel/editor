// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  postFromGame,
  start,
  studioPlay
} from "../helpers/studioPlay.ts";

describe("StudioPlay with the profiler", () => {
  test("asks the game window to stream its profiler when played with the profiler", () => {
    const probe = studioPlay({ start: "arena" });

    probe.play.play("game", { profile: true });

    assert.deepStrictEqual(probe.opened, [
      "jolly-play http://localhost/studio/play/?start=arena&profile="
    ]);
    probe.play.dispose();
  });

  test("mirrors the streamed stats of its game window until the next game starts", (t) => {
    const { play } = studioPlay({
      start: "arena",
      open: () => window
    });
    t.after(() => play.dispose());
    play.play("game");

    postFromGame(start("arena"));
    postFromGame({
      type: "jolly-play-stats",
      timeOrigin: performance.timeOrigin,
      metrics: [{ id: "fps", label: "FPS", unit: "integer" }],
      snapshot: { fps: 60 },
      frames: [{ start: 10, duration: 16 }]
    });
    const streamed = {
      active: play.stats.active,
      definitions: play.stats.definitions.map((metric) => metric.id),
      snapshot: play.stats.snapshot()
    };
    postFromGame(start("arena"));

    assert.deepStrictEqual(streamed, {
      active: true,
      definitions: ["fps"],
      snapshot: { fps: 60 }
    });
    assert.equal(play.stats.active, false);
    assert.deepStrictEqual(play.stats.definitions, []);
  });
});
