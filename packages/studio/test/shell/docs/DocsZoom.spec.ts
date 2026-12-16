// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { DocsZoom } from "../../../src/shell/docs/DocsZoom.ts";

describe("DocsZoom", () => {
  test("steps up to 175% and down to 80%", () => {
    const up: number[] = [];
    for (let zoom = DocsZoom.DEFAULT.larger; zoom !== null; zoom = zoom.larger) {
      up.push(zoom.percent);
    }
    const down: number[] = [];
    for (let zoom = DocsZoom.DEFAULT.smaller; zoom !== null; zoom = zoom.smaller) {
      down.push(zoom.percent);
    }

    assert.deepEqual(up, [115, 130, 150, 175]);
    assert.deepEqual(down, [90, 80]);
  });

  test("parse reads back a saved level and falls back to 100%", () => {
    const cases = [
      ["130", 130],
      [null, 100],
      ["", 100],
      ["101", 100],
      ["large", 100]
    ] as const;

    for (const [text, percent] of cases) {
      assert.equal(DocsZoom.parse(text).percent, percent, String(text));
    }
  });
});
