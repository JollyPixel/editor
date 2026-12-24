// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  captureConsole,
  type ConsoleCall
} from "../../../src/play/report/consoleCapture.ts";
import { formatValues } from "../../../src/play/report/formatValues.ts";

function capturedConsole(
  onCall: () => void = () => undefined
) {
  const written: unknown[][] = [];
  function write(
    ...values: unknown[]
  ): void {
    written.push(values);
  }
  const target = {
    debug: write,
    log: write,
    info: write,
    warn: write,
    error: write
  };
  const calls: ConsoleCall[] = [];
  const capture = captureConsole(target, (call) => {
    calls.push(call);
    onCall();
  });

  return { ...capture, target, write, written, calls };
}

describe("captureConsole", () => {
  test("reports each call with its call site and still writes it", () => {
    const { target, written, calls } = capturedConsole();

    target.log("hp", 3);
    target.warn("low");

    assert.deepEqual(written, [["hp", 3], ["low"]]);
    assert.deepEqual(
      calls.map(({ level, message }) => [level, message]),
      [["log", "hp 3"], ["warn", "low"]]
    );
    assert.equal(calls[0].trace?.origin, "call");
    assert.match(calls[0].trace.stack, /consoleCapture\.spec\.ts/);
  });

  test("reports the stack of an error among the values instead of the call site", () => {
    const { target, calls } = capturedConsole();
    const error = new Error("boom");

    target.error("failed:", error);

    assert.deepEqual(calls, [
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

  test("reports neither the original console, nested calls, nor any once released", () => {
    const { target, original, release, write, written, calls } = capturedConsole(
      () => target.log("nested")
    );

    original.warn("engine");
    target.log("outer");
    release();
    target.log("after");

    assert.deepEqual(calls.map((call) => call.message), ["outer"]);
    assert.equal(target.log, write);
    assert.deepEqual(written, [["engine"], ["outer"], ["nested"], ["after"]]);
  });
});

describe("formatValues", () => {
  test("shows each value as console.log does, a circular reference included", () => {
    function jump(): number {
      return 1;
    }
    const circular: Record<string, unknown> = { name: "hero" };
    circular.self = circular;

    for (const [value, text] of [
      ["hp", "hp"],
      [3, "3"],
      [null, "null"],
      [undefined, "undefined"],
      [{ x: 1, y: [2], jump, cause: new TypeError("bad") },
        "{\"x\":1,\"y\":[2],\"jump\":\"[Function jump]\",\"cause\":\"TypeError: bad\"}"],
      [new TypeError("bad"), "TypeError: bad"],
      [jump, "[Function jump]"],
      [new Map([["a", 1]]), "{\"a\":1}"],
      [new Set([2n]), "[\"2n\"]"],
      [circular, "{\"name\":\"hero\",\"self\":\"[Circular]\"}"]
    ]) {
      assert.equal(formatValues([value, true]), `${text} true`);
    }
  });

  test("cuts very long messages", () => {
    const longest = "x".repeat(10_000);

    assert.equal(formatValues([longest]), longest);
    assert.equal(formatValues([`${longest}x`]), `${longest}…`);
  });
});
