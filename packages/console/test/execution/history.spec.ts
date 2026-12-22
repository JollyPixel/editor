// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { InputHistory } from "#src/execution/InputHistory.ts";
import { Scrollback } from "#src/execution/Scrollback.ts";

function recordHistory(
  lines: string[],
  capacity?: number
): InputHistory {
  const history = new InputHistory(capacity);
  for (const line of lines) {
    history.push(line);
  }

  return history;
}

describe("Scrollback", () => {
  test("keeps the newest entries up to its capacity", () => {
    const scrollback = new Scrollback(3);
    for (const text of ["1", "2", "3", "4", "5"]) {
      scrollback.append("info", text);
    }

    assert.deepEqual(scrollback.entries.map((entry) => entry.text), ["3", "4", "5"]);
    assert.equal(new Scrollback().capacity, 500);
  });

  test("returns the same frozen list until an entry changes", () => {
    const scrollback = new Scrollback();
    const first = scrollback.append("echo", "a");
    const before = scrollback.entries;

    assert.equal(first.pending, false);
    assert.equal(scrollback.entries, before);
    assert.ok(Object.isFrozen(before));

    scrollback.updatePending(first.id, true);
    const pending = scrollback.entries;
    const second = scrollback.append("info", "b");
    const appended = scrollback.entries;
    scrollback.clear();

    assert.notEqual(first.id, second.id);
    assert.deepEqual(before, [first]);
    assert.deepEqual(pending, [{ ...first, pending: true }]);
    assert.equal(appended.length, 2);
    assert.deepEqual(scrollback.entries, []);
  });
});

describe("InputHistory", () => {
  test("walks back and forward, restoring the draft past the newest input", () => {
    const history = recordHistory(["a", "b"]);

    assert.equal(history.previous("draft"), "b");
    assert.equal(history.previous("b"), "a");
    assert.equal(history.previous("a"), null);
    assert.equal(history.next(), "b");
    assert.equal(history.next(), "draft");
    assert.equal(history.next(), null);
  });

  test("skips blank lines and consecutive duplicates, and keeps the newest inputs", () => {
    assert.deepEqual(recordHistory(["a", "a", "  ", "b"]).entries, ["a", "b"]);
    assert.deepEqual(recordHistory(["a", "b", "c"], 2).entries, ["b", "c"]);
    assert.equal(recordHistory([]).capacity, 100);
  });

  test("browses from a recall until a push or stopBrowsing", () => {
    const history = recordHistory(["a", "b"]);
    assert.equal(history.browsing, false);

    history.previous("");
    history.previous("");
    assert.equal(history.browsing, true);
    history.stopBrowsing();
    assert.equal(history.browsing, false);

    history.next();
    assert.equal(history.browsing, true);
    history.push("c");
    assert.equal(history.browsing, false);
    assert.equal(history.previous(""), "c");
  });

  test("a recall past either end does not start browsing", () => {
    const history = recordHistory([]);

    assert.equal(history.previous("draft"), null);
    assert.equal(history.next(), null);
    assert.equal(history.browsing, false);
  });
});
