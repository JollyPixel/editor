// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";

// Import Internal Dependencies
import {
  postFromGame,
  start,
  studioPlay
} from "../helpers/studioPlay.ts";

function stats(
  spans: { name: string; track?: string; start: number; duration: number; }[]
) {
  return {
    type: "jolly-play-stats",
    timeOrigin: performance.timeOrigin,
    metrics: null,
    snapshot: {},
    frames: [],
    spans
  };
}

function delivered(): Promise<void> {
  return setTimeout(10);
}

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
      frames: [{ start: 10, duration: 16 }],
      spans: []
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

  test("records the spans its game window streams while it records", (t) => {
    const { play } = studioPlay({
      start: "arena",
      open: () => window
    });
    t.after(() => play.dispose());
    play.play("game");
    postFromGame(start("arena"));

    play.captures.start({ origin: 0 });

    const args = {
      frame: 9,
      drawCalls: 3,
      gpu: 1.5,
      backend: "WebGPU"
    };
    const span = {
      name: "Scene",
      track: "Passes",
      start: 30,
      duration: 4,
      args
    };
    postFromGame(stats([span]));
    const capture = play.captures.stop();
    postFromGame(stats([{ name: "Late", start: 40, duration: 1 }]));

    assert.deepStrictEqual(capture.toJSON().spans[0].args, args);
    assert.deepStrictEqual(capture.spans.map((span) => [span.name, span.track, span.start]), [
      ["Scene", "Passes", 30]
    ]);
  });

  test("tells its game window when it starts and stops recording", async(t) => {
    await delivered();
    const { play } = studioPlay({
      start: "arena",
      open: () => window
    });
    const told: unknown[] = [];
    function listen(
      event: MessageEvent
    ): void {
      if (event.data?.type === "jolly-play-recording") {
        told.push(event.data.recording);
      }
    }
    window.addEventListener("message", listen);
    t.after(() => {
      window.removeEventListener("message", listen);
      play.dispose();
    });
    play.play("game");
    postFromGame(start("arena"));

    play.captures.start();
    postFromGame(start("arena"));
    postFromGame(stats([]));
    play.captures.stop();
    await delivered();

    assert.deepStrictEqual(told, [true, true, false]);
  });

  test("captures the frames a golem asks for while the game streams", async(t) => {
    const { play } = studioPlay({
      start: "arena",
      open: () => window
    });
    t.after(() => play.dispose());
    await assert.rejects(play.capture({ frames: 2, timeoutMs: 1_000 }), /Play with profiler/);
    play.play("game");
    postFromGame(start("arena"));
    postFromGame(stats([]));

    const captured = play.capture({ frames: 2, timeoutMs: 1_000 });
    const now = performance.now();
    postFromGame({
      ...stats([{ name: "Scene", start: now + 1, duration: 1 }]),
      frames: [{ start: now + 1, duration: 16 }]
    });
    await assert.rejects(play.capture({ frames: 2, timeoutMs: 1_000 }), /already records/);
    postFromGame({ ...stats([]), frames: [{ start: now + 20, duration: 16 }] });
    const capture = await captured;

    assert.equal(play.captures.recording, false);
    assert.ok(typeof capture === "object" && capture !== null && "frames" in capture);
    assert.ok(Array.isArray(capture.frames));
    assert.equal(capture.frames.length, 2);
  });

  test("fails a capture when the game stops before its end", async(t) => {
    const { play } = studioPlay({
      start: "arena",
      open: () => window
    });
    t.after(() => play.dispose());
    play.play("game");
    postFromGame(start("arena"));
    postFromGame(stats([]));

    const captured = play.capture({ frames: 10, timeoutMs: 1_000 });
    postFromGame(start("arena"));

    await assert.rejects(captured, /stopped before/);
    assert.equal(play.captures.recording, false);
  });
});
