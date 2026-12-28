// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import type {
  PlayLogEntry,
  PlayMessage
} from "#src/window/protocol.ts";
import {
  PlayReporter,
  type PlayReport
} from "#src/player/report/PlayReporter.ts";

// CONSTANTS
const kScriptUrl = "http://localhost/api/game/modules/Player.ts.js";
const kEngineUrl = "http://localhost/play/index.js";
const kStack = [
  "Error: boom",
  `    at update (${kScriptUrl}:4:2)`,
  `    at tick (${kEngineUrl}:9:1)`
].join("\n");
const kReport: PlayReport = {
  level: "log",
  source: "console",
  message: "a",
  trace: null
};

function reporter() {
  const posted: PlayMessage[] = [];
  const reports = new PlayReporter({
    studio: {
      postMessage: (message) => posted.push(message)
    },
    sources: {
      resolve: async(frame) => {
        if (frame.url !== kScriptUrl) {
          throw new Error("no source");
        }

        return {
          call: frame.call,
          file: "Player.ts",
          line: frame.line,
          column: frame.column,
          script: "player-1"
        };
      }
    },
    now: () => 42
  });

  return {
    reports,
    posted,
    async flushed(): Promise<PlayLogEntry[]> {
      await reports.flush();
      const message = posted.at(-1);
      assert.ok(message?.type === "jolly-play-logs");

      return message.entries;
    }
  };
}

describe("PlayReporter", () => {
  test("announces the run, then posts its reports together on flush", async() => {
    const { reports, posted } = reporter();
    const warning = {
      level: "warn",
      source: "logger",
      namespace: "ecs",
      message: "b"
    } as const;

    reports.started("arena");
    reports.report(kReport);
    reports.report({ ...warning, trace: null });
    await reports.flush();
    await reports.flush();

    assert.deepEqual(posted, [
      {
        type: "jolly-play-start",
        scene: "arena",
        time: 42
      },
      {
        type: "jolly-play-logs",
        entries: [
          {
            level: "log",
            source: "console",
            namespace: "",
            message: "a",
            time: 42,
            frames: []
          },
          {
            ...warning,
            time: 42,
            frames: []
          }
        ]
      }
    ]);
  });

  test("keeps every frame of an error, only the script frames of a call site", async() => {
    const { reports, flushed } = reporter();

    for (const origin of ["error", "call"] as const) {
      reports.report({ ...kReport, trace: { origin, stack: kStack } });
    }

    assert.deepEqual(
      (await flushed()).map(({ frames }) => frames.map(({ file }) => file)),
      [["Player.ts", kEngineUrl], ["Player.ts"]]
    );
  });

  test("drops what floods past 500 reports and says how many", async() => {
    const { reports, flushed } = reporter();

    for (let index = 0; index < 503; index++) {
      reports.report(kReport);
    }
    const entries = await flushed();

    assert.equal(entries.length, 501);
    assert.equal(entries[500].message, "3 more messages were dropped: too many at once.");
  });

  test("posts on its own after the delay", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { reports, posted } = reporter();

    reports.report(kReport);
    assert.equal(posted.length, 0);
    t.mock.timers.tick(100);
    await setImmediate();
    assert.equal(posted.length, 1);
  });
});
