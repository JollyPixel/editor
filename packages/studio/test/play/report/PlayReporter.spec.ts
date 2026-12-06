// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { PlayMessage } from "../../../src/play/protocol.ts";
import { PlayReporter } from "../../../src/play/report/PlayReporter.ts";

// CONSTANTS
const kScriptUrl = "http://localhost/api/game/modules/Player.ts.js";
const kStack = [
  "Error: boom",
  `    at update (${kScriptUrl}:4:2)`,
  "    at tick (http://localhost/play/index.js:9:1)"
].join("\n");

function reporter() {
  const posted: PlayMessage[] = [];
  const reports = new PlayReporter({
    post: (message) => posted.push(message),
    sources: {
      resolve: (frame) => Promise.resolve({
        call: frame.call,
        file: frame.url === kScriptUrl ? "Player.ts" : frame.url,
        line: frame.line,
        column: frame.column,
        script: frame.url === kScriptUrl ? "player-1" : null
      })
    },
    now: () => 42
  });

  return { reports, posted };
}

describe("PlayReporter", () => {
  test("announces the run, then posts its reports together on flush", async() => {
    const { reports, posted } = reporter();

    reports.started("arena");
    reports.report({ level: "log", source: "console", message: "a", trace: null });
    reports.report({ level: "warn", source: "logger", namespace: "ecs", message: "b", trace: null });
    await reports.flush();
    await reports.flush();

    assert.deepStrictEqual(posted, [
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
            level: "warn",
            source: "logger",
            namespace: "ecs",
            message: "b",
            time: 42,
            frames: []
          }
        ]
      }
    ]);
  });

  test("keeps every frame of an error, only the script frames of a call site", async() => {
    const { reports, posted } = reporter();

    reports.report({
      level: "error",
      source: "uncaught",
      message: "boom",
      trace: { origin: "error", stack: kStack }
    });
    reports.report({
      level: "log",
      source: "console",
      message: "hp",
      trace: { origin: "call", stack: kStack }
    });
    await reports.flush();

    const [message] = posted;
    assert.ok(message?.type === "jolly-play-logs");
    assert.deepStrictEqual(
      message.entries.map((entry) => entry.frames.map((frame) => frame.file)),
      [
        ["Player.ts", "http://localhost/play/index.js"],
        ["Player.ts"]
      ]
    );
  });

  test("drops what floods past 500 reports and says how many", async() => {
    const { reports, posted } = reporter();

    for (let index = 0; index < 503; index++) {
      reports.report({ level: "log", source: "console", message: `${index}`, trace: null });
    }
    await reports.flush();

    const [message] = posted;
    assert.ok(message?.type === "jolly-play-logs");
    assert.equal(message.entries.length, 501);
    assert.equal(message.entries.at(-1)?.message, "3 more messages were dropped: too many at once.");
  });

  test("posts on its own after the delay", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { reports, posted } = reporter();

    reports.report({ level: "log", source: "console", message: "a", trace: null });
    const before = posted.length;
    t.mock.timers.tick(100);
    await reports.flush();

    assert.deepStrictEqual([before, posted.length], [0, 1]);
  });
});
