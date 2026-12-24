// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CaptureRecorder,
  StatsRecorder,
  type MetricDefinition
} from "@jolly-pixel/profiler";

// Import Internal Dependencies
import type { PlayStatsMessage } from "../../../src/play/protocol.ts";
import { PlayStatsStream } from "../../../src/play/report/PlayStatsStream.ts";
import { postFromGame } from "../../helpers/studioPlay.ts";

function streamHarness(
  metric: Partial<MetricDefinition> = {}
) {
  let now = 0;
  let flushes = 0;
  const clock = {
    now: () => now,
    epoch: () => now
  };
  const stats = new StatsRecorder({
    refreshInterval: 250,
    performance: clock
  });
  stats.addMetric({
    id: "frames",
    label: "Frames",
    sample: () => flushes,
    ...metric
  });
  const captures = new CaptureRecorder(stats, { clock });
  const posted: PlayStatsMessage[] = [];

  return {
    captures,
    posted,
    stream: new PlayStatsStream({
      stats,
      captures,
      studio: window,
      post: (message) => posted.push(message)
    }),
    flush: () => {
      stats.begin();
      now += 300;
      flushes++;
      stats.end();
    }
  };
}

describe("PlayStatsStream", () => {
  test("posts each flush with its frames, and the metrics only when they change", () => {
    const { posted, stream, flush } = streamHarness({
      format: (value) => `${value} f`,
      palette: { ink: "red" }
    });

    flush();
    flush();
    stream.dispose();
    flush();

    assert.deepEqual(
      posted.map(({ timeOrigin, snapshot, frames }) => [timeOrigin, snapshot.frames, frames.length]),
      [[performance.timeOrigin, 1, 1], [performance.timeOrigin, 2, 1]]
    );
    assert.deepEqual(
      posted[0].metrics?.find((metric) => metric.id === "frames"),
      { id: "frames", label: "Frames", palette: { ink: "red" } }
    );
    assert.equal(posted[1].metrics, null);
  });

  test("records while the studio does and posts the spans it keeps", () => {
    const { captures, posted, stream, flush } = streamHarness();
    const stranger = new MessageChannel().port1;
    function control(
      recording?: boolean,
      source?: MessageEventSource,
      origin?: string
    ): void {
      postFromGame({ type: "jolly-play-recording", recording }, source, origin);
    }

    captures.span({ name: "Before", start: 0, duration: 1 });
    control(true);
    captures.span({ name: "Scene", track: "Passes", start: 0, duration: 2 });
    flush();
    control(false);
    captures.span({ name: "After", start: 300, duration: 1 });
    control();
    control(true, stranger);
    control(true, window, "http://elsewhere");
    stranger.close();
    assert.equal(captures.recording, false);
    flush();
    stream.dispose();

    assert.deepEqual(
      posted.map(({ spans }) => spans.map((span) => span.name)),
      [["Scene"], []]
    );
  });
});
