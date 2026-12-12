// Import Node.js Dependencies
import { existsSync } from "node:fs";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CaptureRecorder,
  StatsRecorder
} from "@jolly-pixel/profiler";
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
      captures: new CaptureRecorder(stats),
      studio: window,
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
    new PlayStatsStream({
      stats,
      captures: new CaptureRecorder(stats),
      studio: window,
      post: (message) => posted.push(message)
    });

    stats.begin();
    now += 1_000;
    stats.end();

    assert.deepStrictEqual(
      posted[0]?.metrics?.find((metric) => metric.id === "frames"),
      { id: "frames", label: "Frames", palette: { ink: "red" } }
    );
  });

  test("records while the studio does and posts the spans it keeps", () => {
    let now = 0;
    const clock = { now: () => now, epoch: () => now };
    const stats = new StatsRecorder({ refreshInterval: 250, performance: clock });
    const captures = new CaptureRecorder(stats, { clock });
    const posted: PlayStatsMessage[] = [];
    const stream = new PlayStatsStream({
      stats,
      captures,
      studio: window,
      post: (message) => posted.push(message)
    });
    function control(
      data: unknown,
      source: MessageEventSource = window
    ): void {
      window.dispatchEvent(new MessageEvent("message", {
        source,
        origin: location.origin,
        data
      }));
    }
    function flush(): void {
      stats.begin();
      now += 300;
      stats.end();
    }

    captures.span({ name: "Before", start: now, duration: 1 });
    control({ type: "jolly-play-recording", recording: true });
    captures.span({ name: "Scene", track: "Passes", start: now, duration: 2 });
    flush();
    control({ type: "jolly-play-recording", recording: false });
    captures.span({ name: "After", start: now, duration: 1 });
    control({ type: "jolly-play-recording" });
    const stranger = new MessageChannel().port1;
    control({ type: "jolly-play-recording", recording: true }, stranger);
    stranger.close();
    flush();
    stream.dispose();

    assert.deepStrictEqual(posted.map((message) => message.spans.map((span) => span.name)), [
      ["Scene"],
      []
    ]);
    assert.equal(captures.recording, false);
  });

  test("lives where a game export leaves it out", () => {
    assert.ok(existsSync(new URL(PLAYER_STATS_STREAM_SOURCE, kStudioRoot)));
  });
});
