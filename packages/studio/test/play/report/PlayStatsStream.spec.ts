// Import Node.js Dependencies
import { existsSync } from "node:fs";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { StatsRecorder } from "@jolly-pixel/profiler";
import { PLAYER_STATS_STREAM_SOURCE } from "@jolly-pixel/server";

// Import Internal Dependencies
import { PlayStatsStream } from "../../../src/play/report/PlayStatsStream.ts";
import type { PlayStatsMessage } from "../../../src/play/protocol.ts";

// CONSTANTS
const kStudioRoot = new URL("../../../", import.meta.url);

describe("PlayStatsStream", () => {
  test("posts each flush with its frames, and the metrics only when they change", () => {
    let now = 0;
    const stats = new StatsRecorder({
      refreshInterval: 250,
      performance: { now: () => now }
    });
    let frames = 0;
    stats.addMetric({
      id: "frames",
      label: "Frames",
      unit: "count",
      sample: () => frames
    });
    const posted: PlayStatsMessage[] = [];
    const stream = new PlayStatsStream({
      stats,
      post: (message) => posted.push(message),
      timeOrigin: 42
    });

    for (let flush = 0; flush < 2; flush++) {
      stats.begin();
      now += 300;
      frames++;
      stats.end();
    }
    stream.dispose();
    stats.begin();
    now += 300;
    stats.end();

    assert.deepStrictEqual(posted.map((message) => {
      return {
        timeOrigin: message.timeOrigin,
        metrics: message.metrics?.some((metric) => metric.id === "frames") ?? null,
        frames: message.snapshot.frames,
        flushedFrames: message.frames.length
      };
    }), [
      { timeOrigin: 42, metrics: true, frames: 1, flushedFrames: 1 },
      { timeOrigin: 42, metrics: null, frames: 2, flushedFrames: 1 }
    ]);
  });

  test("drops what cannot cross postMessage from the metrics it posts", () => {
    let now = 0;
    const stats = new StatsRecorder({ performance: { now: () => now } });
    stats.addMetric({
      id: "frames",
      label: "Frames",
      format: (value) => `${value} f`,
      palette: { ink: "red" },
      sample: () => 0
    });
    const posted: PlayStatsMessage[] = [];
    new PlayStatsStream({ stats, post: (message) => posted.push(message) });

    stats.begin();
    now += 1_000;
    stats.end();

    assert.deepStrictEqual(
      posted[0]?.metrics?.find((metric) => metric.id === "frames"),
      { id: "frames", label: "Frames", palette: { ink: "red" } }
    );
  });

  test("lives where a game export leaves it out", () => {
    assert.ok(existsSync(new URL(PLAYER_STATS_STREAM_SOURCE, kStudioRoot)));
  });
});
