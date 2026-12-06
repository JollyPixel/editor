// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  captureConsole,
  type CapturedConsole,
  type ConsoleCall
} from "../../../src/play/report/consoleCapture.ts";

function fakeConsole(): CapturedConsole & { written: unknown[][]; } {
  const written: unknown[][] = [];
  function write(
    ...values: unknown[]
  ): void {
    written.push(values);
  }

  return {
    written,
    debug: write,
    log: write,
    info: write,
    warn: write,
    error: write
  };
}

describe("captureConsole", () => {
  test("reports each call with its call site and still writes it", () => {
    const target = fakeConsole();
    const calls: ConsoleCall[] = [];
    captureConsole(target, (call) => calls.push(call));

    target.log("hp", 3);
    target.warn("low");

    assert.deepStrictEqual(target.written, [["hp", 3], ["low"]]);
    assert.deepStrictEqual(calls.map((call) => [call.level, call.message]), [
      ["log", "hp 3"],
      ["warn", "low"]
    ]);
    const { trace } = calls[0];
    assert.ok(trace !== null);
    assert.equal(trace.origin, "call");
    assert.match(trace.stack, /consoleCapture\.spec\.ts/);
  });

  test("reports the stack of an error among the values instead of the call site", () => {
    const target = fakeConsole();
    const calls: ConsoleCall[] = [];
    captureConsole(target, (call) => calls.push(call));
    const error = new Error("boom");

    target.error("failed:", error);

    assert.deepStrictEqual(calls, [
      {
        level: "error",
        message: "failed: Error: boom",
        trace: {
          origin: "error",
          stack: error.stack
        }
      }
    ]);
  });

  test("writes through the original console without reporting", () => {
    const target = fakeConsole();
    const calls: ConsoleCall[] = [];
    const { original } = captureConsole(target, (call) => calls.push(call));

    original.warn("engine");

    assert.deepStrictEqual(target.written, [["engine"]]);
    assert.deepStrictEqual(calls, []);
  });

  test("ignores the calls made while reporting, and restores the console", () => {
    const target = fakeConsole();
    const { log } = target;
    const calls: ConsoleCall[] = [];
    const { release } = captureConsole(target, (call) => {
      calls.push(call);
      target.log("nested");
    });

    target.log("outer");
    release();
    target.log("after");

    assert.deepStrictEqual(calls.map((call) => call.message), ["outer"]);
    assert.equal(target.log, log);
    assert.deepStrictEqual(target.written, [["outer"], ["nested"], ["after"]]);
  });
});
