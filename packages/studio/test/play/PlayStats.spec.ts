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

function message(
  options: Partial<PlayStatsMessage> = {}
): PlayStatsMessage {
  return {
    type: "jolly-play-stats",
    timeOrigin: 1_000,
    metrics: null,
    snapshot: {},
    frames: [],
    spans: [],
    ...options
  };
}

describe("PlayStats", () => {
  test("takes the metrics, snapshot and history the game streams", () => {
    const stats = new PlayStats({ timeOrigin: 1_000 });
    const snapshots: Record<string, number>[] = [];
    stats.subscribe((snapshot) => snapshots.push({ ...snapshot }));

    stats.apply(message({
      metrics: [{ id: "fps", label: "FPS", unit: "integer", better: "higher" }],
      snapshot: { fps: 58 }
    }));
    const revision = stats.revision;
    stats.apply(message({ snapshot: { fps: 60 } }));

    assert.deepStrictEqual(stats.definitions, [
      { id: "fps", label: "FPS", unit: "integer", better: "higher" }
    ]);
    assert.equal(stats.revision, revision);
    assert.deepStrictEqual(stats.snapshot(), { fps: 60 });
    assert.deepStrictEqual(stats.history("fps"), [58, 60]);
    assert.deepStrictEqual(snapshots, [{ fps: 58 }, { fps: 60 }]);
  });

  test("moves the game's frames onto the studio's clock", () => {
    const stats = new PlayStats({ timeOrigin: 1_000 });
    const frames: { start: number; duration: number; }[] = [];
    stats.subscribeFrames((frame) => frames.push(frame));

    stats.apply(message({
      timeOrigin: 1_250,
      frames: [{ start: 10, duration: 16 }]
    }));

    assert.deepStrictEqual(frames, [{ start: 260, duration: 16 }]);
  });

  test("moves the game's spans onto the studio's clock", () => {
    const stats = new PlayStats({ timeOrigin: 1_000 });
    const spans: { name: string; start: number; }[] = [];
    stats.subscribeSpans((span) => spans.push({ name: span.name, start: span.start }));

    stats.apply(message({
      timeOrigin: 1_250,
      spans: [{ name: "Scene", track: "Passes", start: 10, duration: 2, args: { kind: "scene" } }]
    }));

    assert.deepStrictEqual(spans, [{ name: "Scene", start: 260 }]);
  });

  test("drops the history of metrics the game no longer reports", () => {
    const stats = new PlayStats();

    stats.apply(message({
      metrics: [{ id: "fps", label: "FPS" }, { id: "draws", label: "Draws" }],
      snapshot: { fps: 60, draws: 12 }
    }));
    stats.apply(message({ metrics: [{ id: "fps", label: "FPS" }] }));

    assert.deepStrictEqual(stats.history("draws"), []);
    assert.deepStrictEqual(stats.history("fps"), [60]);
  });

  test("is active from the first stream until reset", () => {
    const stats = new PlayStats();
    const changes: boolean[] = [];
    stats.subscribeActive((active) => changes.push(active));

    stats.apply(message());
    stats.apply(message());
    stats.reset();

    assert.deepStrictEqual(changes, [true, false]);
    assert.deepStrictEqual(stats.snapshot(), {});
  });

  test("feeds a capture recorder like a local runtime", () => {
    const stats = new PlayStats({ timeOrigin: performance.timeOrigin });
    const captures = new CaptureRecorder(stats);
    captures.start({ origin: 0 });

    stats.apply(message({
      timeOrigin: performance.timeOrigin,
      metrics: [{ id: "fps", label: "FPS", unit: "integer" }],
      snapshot: { fps: 60 },
      frames: [{ start: 5, duration: 16 }]
    }));
    const capture = captures.stop();

    assert.deepStrictEqual(capture.metrics.map((metric) => metric.id), ["fps"]);
    assert.equal(capture.samples.length, 1);
    assert.deepStrictEqual(capture.frames, [{ start: 5, duration: 16 }]);
  });

  test("resolves frames(count) once that many frames arrived, and rejects when the game stops", async() => {
    const stats = new PlayStats({ timeOrigin: 1_000 });
    const frame = { start: 5, duration: 16 };

    const counted = stats.frames(3);
    stats.apply(message({ frames: [frame, frame] }));
    stats.apply(message({ frames: [frame] }));
    const stopped = stats.frames(10);
    stats.apply(message({ frames: [frame] }));
    stats.reset();

    await counted;
    await assert.rejects(stopped, /stopped before its frames arrived/);
  });
});
