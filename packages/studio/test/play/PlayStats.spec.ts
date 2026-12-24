// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CaptureRecorder } from "@jolly-pixel/profiler";

// Import Internal Dependencies
import { PlayStats } from "../../src/play/PlayStats.ts";
import type { PlayStatsMessage } from "../../src/play/protocol.ts";

// CONSTANTS
const kFps = {
  id: "fps",
  label: "FPS",
  unit: "integer",
  better: "higher"
} as const;
const kFrame = {
  start: 10,
  duration: 16
};

function message(
  options: Partial<PlayStatsMessage> = {}
): PlayStatsMessage {
  return {
    type: "jolly-play-stats",
    timeOrigin: 1_250,
    metrics: null,
    snapshot: {},
    frames: [],
    spans: [],
    ...options
  };
}

describe("PlayStats", () => {
  test("takes the metrics, snapshot and history the game streams", () => {
    const stats = new PlayStats();
    const snapshots: Record<string, number>[] = [];
    stats.subscribe((snapshot) => snapshots.push({ ...snapshot }));

    stats.apply(message({
      metrics: [kFps, { id: "draws", label: "Draws" }],
      snapshot: { fps: 58, draws: 12 }
    }));
    const { revision } = stats;
    stats.apply(message({ snapshot: { fps: 60, draws: 12 } }));

    assert.equal(stats.revision, revision);
    assert.deepEqual(stats.snapshot(), { fps: 60, draws: 12 });
    assert.deepEqual(snapshots, [{ fps: 58, draws: 12 }, { fps: 60, draws: 12 }]);
    stats.apply(message({ metrics: [kFps] }));
    assert.deepEqual(stats.definitions, [kFps]);
    assert.deepEqual(stats.history("fps"), [58, 60]);
    assert.deepEqual(stats.history("draws"), []);
  });

  test("moves the game's frames and spans onto the studio's clock", () => {
    const stats = new PlayStats({ timeOrigin: 1_000 });
    const received: unknown[] = [];
    const span = {
      name: "Scene",
      track: "Passes",
      start: 20,
      duration: 2
    };
    stats.subscribeFrames((frame) => received.push(frame));
    stats.subscribeFrames(() => assert.fail("unsubscribed"))();
    stats.subscribeSpans(({ name, start }) => received.push([name, start]));

    stats.apply(message({
      frames: [kFrame],
      spans: [span]
    }));

    assert.deepEqual(received, [{ start: 260, duration: 16 }, ["Scene", 270]]);
  });

  test("is active from the first stream until reset", () => {
    const stats = new PlayStats();
    const changes: boolean[] = [];
    stats.subscribeActive((active) => changes.push(active));

    stats.apply(message({ snapshot: { fps: 60 } }));
    stats.apply(message());
    stats.reset();

    assert.deepEqual(changes, [true, false]);
    assert.deepEqual(stats.snapshot(), {});
  });

  test("feeds a capture recorder like a local runtime", () => {
    const { timeOrigin } = performance;
    const stats = new PlayStats({ timeOrigin });
    const captures = new CaptureRecorder(stats);

    captures.start({ origin: 0 });
    stats.apply(message({
      timeOrigin,
      metrics: [kFps],
      snapshot: { fps: 60 },
      frames: [kFrame]
    }));
    const capture = captures.stop();

    assert.deepEqual(capture.metrics.map((metric) => metric.id), ["fps"]);
    assert.equal(capture.samples.length, 1);
    assert.deepEqual(capture.frames, [kFrame]);
  });

  test("resolves frames(count) once that many frames arrived, and rejects when the game stops", async() => {
    const stats = new PlayStats();

    const counted = stats.frames(3);
    stats.apply(message({ frames: [kFrame, kFrame] }));
    stats.apply(message({ frames: [kFrame] }));
    const stopped = stats.frames(10);
    stats.apply(message({ frames: [kFrame] }));
    stats.reset();

    await counted;
    await assert.rejects(stopped, /stopped before its frames arrived/);
  });
});
