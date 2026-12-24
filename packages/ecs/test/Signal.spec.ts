// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SignalEvent } from "../src/index.ts";

describe("SignalEvent", () => {
  test("calls the listeners connected when the emit started, until they disconnect", () => {
    const signal = new SignalEvent<[string]>();
    const calls: string[] = [];
    function late(value: string) {
      calls.push(`late:${value}`);
    }
    const first = signal.connect((value) => {
      calls.push(`first:${value}`);
      first.disconnect();
      signal.connect(late);
    });
    signal.connect((value) => calls.push(`second:${value}`));
    signal.connect((value) => calls.push(`once:${value}`), { once: true });
    signal.emit("a");
    signal.emit("b");
    signal.clear();
    signal.emit("c");
    assert.deepEqual(calls, ["first:a", "second:a", "once:a", "second:b", "late:b"]);
  });

  test("resolves next() with the arguments of the following emit", async() => {
    const signal = new SignalEvent<[amount: number, source: string]>();
    const next = signal.next();
    signal.emit(10, "fireball");
    signal.emit(20, "arrow");
    assert.deepEqual(await next, [10, "fireball"]);
  });
});
