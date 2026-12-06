// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PLAY_LOG_CHANGE,
  PlayLog,
  type PlayLogRow
} from "../../src/play/PlayLog.ts";
import type {
  PlayLogEntry,
  PlayLogLevel
} from "../../src/play/protocol.ts";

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

function describeRow(
  row: PlayLogRow
): string {
  return row.kind === "run" ?
    `run ${row.scene}` :
    `${row.entry.message} ×${row.count}`;
}

describe("PlayLog", () => {
  test("merges identical messages in a row into one counted row", () => {
    const log = new PlayLog();

    log.start("arena", 0);
    log.append([entry("tick"), entry("tick"), entry("hit"), entry("tick")]);
    log.append([entry("tick")]);

    assert.deepStrictEqual(log.rows.map(describeRow), [
      "run arena",
      "tick ×2",
      "hit ×1",
      "tick ×2"
    ]);
  });

  test("keeps apart messages that differ by level", () => {
    const log = new PlayLog();

    log.append([entry("tick"), entry("tick", "warn")]);

    assert.deepStrictEqual(log.rows.map(describeRow), ["tick ×1", "tick ×1"]);
  });

  test("counts messages by level, merged ones included", () => {
    const log = new PlayLog();

    log.append([entry("a"), entry("a"), entry("b", "warn"), entry("c", "info")]);

    assert.deepStrictEqual(log.counts(), {
      debug: 0,
      log: 2,
      info: 1,
      warn: 1,
      error: 0
    });
  });

  test("fails while one of its rows is an error, until cleared", () => {
    const log = new PlayLog();

    log.append([entry("a", "warn")]);
    const beforeError = log.failed;
    log.append([entry("boom", "error")]);
    const afterError = log.failed;
    log.clear();

    assert.deepStrictEqual([beforeError, afterError, log.failed], [false, true, false]);
    assert.deepStrictEqual(log.rows, []);
  });

  test("empties itself when a run starts only while clearsOnStart answers true", () => {
    let clears = false;
    const log = new PlayLog({ clearsOnStart: () => clears });

    log.start("arena", 0);
    log.append([entry("a")]);
    log.start("menu", 0);
    const kept = log.rows.map(describeRow);
    clears = true;
    log.start("arena", 0);

    assert.deepEqual(kept, ["run arena", "a ×1", "run menu"]);
    assert.deepEqual(log.rows.map(describeRow), ["run arena"]);
  });

  test("drops its oldest rows past its capacity", () => {
    const log = new PlayLog({ capacity: 2 });

    log.start("arena", 0);
    log.append([entry("a"), entry("b")]);

    assert.deepStrictEqual(log.rows.map(describeRow), ["a ×1", "b ×1"]);
  });

  test("announces each start, append and clear", () => {
    const log = new PlayLog();
    let changes = 0;
    log.addEventListener(PLAY_LOG_CHANGE, () => changes++);

    log.start("arena", 0);
    log.append([entry("a")]);
    log.clear();

    assert.equal(changes, 3);
  });
});
