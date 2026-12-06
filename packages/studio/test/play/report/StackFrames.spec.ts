// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { parseStack } from "../../../src/play/report/StackFrames.ts";

describe("parseStack", () => {
  test("reads Chromium frames, named, anonymous and async", () => {
    const stack = [
      "Error: boom",
      "    at Player.update (http://localhost/api/game/modules/Player.ts.js?revision=2:12:5)",
      "    at http://localhost/play/index.js:3:9",
      "    at async load (http://localhost/play/index.js:40:1)",
      "    at <anonymous>"
    ].join("\n");

    assert.deepStrictEqual(parseStack(stack), [
      {
        call: "Player.update",
        url: "http://localhost/api/game/modules/Player.ts.js?revision=2",
        line: 12,
        column: 5
      },
      {
        call: "",
        url: "http://localhost/play/index.js",
        line: 3,
        column: 9
      },
      {
        call: "load",
        url: "http://localhost/play/index.js",
        line: 40,
        column: 1
      }
    ]);
  });

  test("reads Firefox and Safari frames", () => {
    const stack = [
      "update@http://localhost/api/game/modules/Player.ts.js:12:5",
      "@http://localhost/play/index.js:3:9"
    ].join("\n");

    assert.deepStrictEqual(parseStack(stack).map((frame) => frame.call), ["update", ""]);
  });
});
