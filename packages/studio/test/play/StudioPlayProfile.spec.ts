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
  studioPlay,
  type PlayProbe
} from "../helpers/studioPlay.ts";

function stream(
  fields: object = {}
): void {
  postFromGame({
    type: "jolly-play-stats",
    timeOrigin: performance.timeOrigin,
    metrics: null,
    snapshot: {},
    frames: [],
    spans: [],
    ...fields
  });
}

function playing(): PlayProbe {
  const probe = studioPlay({
    open: () => window
  });
  probe.play.play("game");
  postFromGame(start("arena"));

  return probe;
}

describe("StudioPlay with the profiler", () => {
  test("mirrors the streamed stats of its game window until the next game starts", () => {
    using probe = playing();
    const { stats } = probe.play;

    stream({
      metrics: [{ id: "fps", label: "FPS", unit: "integer" }],
      snapshot: { fps: 60 }
    });
    assert.equal(stats.active, true);
    assert.deepEqual(stats.definitions.map((metric) => metric.id), ["fps"]);
    assert.deepEqual(stats.snapshot(), { fps: 60 });

    postFromGame(start("arena"));
    assert.equal(stats.active, false);
    assert.deepEqual(stats.definitions, []);
  });

  test("records the spans its game window streams while it records", () => {
    using probe = playing();
    const { captures } = probe.play;
    const span = {
      name: "Scene",
      track: "Passes",
      start: 30,
      duration: 4,
      args: {
        frame: 9,
        drawCalls: 3,
        gpu: 1.5,
        backend: "WebGPU"
      }
    };

    captures.start({ origin: 0 });
    stream({ spans: [span] });
    const capture = captures.stop();
    stream({ spans: [{ ...span, name: "Late" }] });

    assert.deepEqual(
      capture.spans.map(({ name, track, start }) => [name, track, start]),
      [["Scene", "Passes", 30]]
    );
    assert.deepEqual(capture.toJSON().spans[0].args, span.args);
  });

  test("tells its game window when it starts and stops recording", async(t) => {
    await setTimeout(10);
    const told: unknown[] = [];
    const listening = new AbortController();
    t.after(() => listening.abort());
    window.addEventListener("message", ({ data }) => {
      if (data?.type === "jolly-play-recording") {
        told.push(data.recording);
      }
    }, { signal: listening.signal });
    using probe = playing();

    probe.play.captures.start();
    postFromGame(start("arena"));
    stream();
    probe.play.captures.stop();
    await setTimeout(10);

    assert.deepEqual(told, [true, true, false]);
  });

  test("captures the frames a golem asks for while the game streams", async() => {
    using idle = studioPlay();
    await assert.rejects(idle.play.capture({ frames: 2, timeoutMs: 1_000 }), /Play with profiler/);
    using probe = playing();
    const { play } = probe;
    stream();

    const captured = play.capture({ frames: 2, timeoutMs: 1_000 });
    const now = performance.now();
    stream({ frames: [{ start: now + 1, duration: 16 }] });
    await assert.rejects(play.capture({ frames: 2, timeoutMs: 1_000 }), /already records/);
    stream({ frames: [{ start: now + 20, duration: 16 }] });

    assert.partialDeepStrictEqual(await captured, {
      frames: [{ duration: 16 }, { duration: 16 }]
    });
    assert.equal(play.captures.recording, false);
  });

  test("fails a capture when the game stops before its end", async() => {
    using probe = playing();
    stream();

    const captured = probe.play.capture({ frames: 10, timeoutMs: 1_000 });
    postFromGame(start("arena"));

    await assert.rejects(captured, /stopped before/);
    assert.equal(probe.play.captures.recording, false);
  });
});
