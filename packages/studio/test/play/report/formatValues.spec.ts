// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { formatValues } from "../../../src/play/report/formatValues.ts";

describe("formatValues", () => {
  test("joins strings, primitives and objects as console.log shows them", () => {
    assert.equal(
      formatValues(["hp", 3, true, null, undefined, { x: 1, y: [2] }]),
      "hp 3 true null undefined {\"x\":1,\"y\":[2]}"
    );
  });

  test("names errors, functions, maps and sets", () => {
    function jump(): number {
      return 1;
    }

    assert.equal(
      formatValues([
        new TypeError("bad"),
        jump,
        new Map([["a", 1]]),
        new Set([2n])
      ]),
      "TypeError: bad [Function jump] {\"a\":1} [\"2n\"]"
    );
  });

  test("marks circular references instead of throwing", () => {
    const actor: Record<string, unknown> = { name: "hero" };
    actor.self = actor;

    assert.equal(formatValues([actor]), "{\"name\":\"hero\",\"self\":\"[Circular]\"}");
  });

  test("cuts very long messages", () => {
    const text = formatValues(["x".repeat(20_000)]);

    assert.equal(text.length, 10_001);
    assert.ok(text.endsWith("…"));
  });
});
