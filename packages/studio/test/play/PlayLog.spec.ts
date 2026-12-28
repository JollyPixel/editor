// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  PlayLogEntry,
  PlayLogLevel
} from "@jolly-pixel/game";

// Import Internal Dependencies
import {
  PLAY_LOG_CHANGE,
  PlayLog
} from "../../src/play/PlayLog.ts";
import { describeRow } from "../helpers/studioPlay.ts";

function entry(
  message: string,
  level: PlayLogLevel = "log"
): PlayLogEntry {
  return {
    level,
    source: "console",
    namespace: "",
    message,
    time: 0,
    frames: []
  };
}

describe("PlayLog", () => {
  test("merges identical messages of a level in a row into one counted row", () => {
    const log = new PlayLog();

    log.start("arena", 0);
    log.append([entry("tick"), entry("tick"), entry("hit", "info"), entry("tick")]);
    log.append([entry("tick"), entry("tick", "warn")]);

    assert.deepEqual(log.rows.map(describeRow), [
      "run arena",
      "log tick ×2",
      "info hit ×1",
      "log tick ×2",
      "warn tick ×1"
    ]);
    assert.deepEqual(log.counts(), {
      debug: 0,
      log: 4,
      info: 1,
      warn: 1,
      error: 0
    });
  });

  test("fails while one of its rows is an error, until cleared, and announces each change", () => {
    const log = new PlayLog();
    const failures: boolean[] = [];
    log.addEventListener(PLAY_LOG_CHANGE, () => failures.push(log.failed));

    log.start("arena", 0);
    log.append([entry("a", "warn")]);
    log.append([entry("boom", "error")]);
    log.clear();

    assert.deepEqual(failures, [false, false, true, false]);
    assert.deepEqual(log.rows, []);
  });

  test("empties itself when a run starts only while clearsOnStart answers true", () => {
    let clears = false;
    const log = new PlayLog({ clearsOnStart: () => clears });

    log.append([entry("a")]);
    log.start("menu", 0);
    assert.deepEqual(log.rows.map(describeRow), ["log a ×1", "run menu"]);
    clears = true;
    log.start("arena", 0);
    assert.deepEqual(log.rows.map(describeRow), ["run arena"]);
  });

  test("drops its oldest rows past its capacity", () => {
    const log = new PlayLog({ capacity: 2 });

    log.start("arena", 0);
    log.append([entry("a"), entry("b")]);

    assert.deepEqual(log.rows.map(describeRow), ["log a ×1", "log b ×1"]);
  });
});
