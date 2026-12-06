// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { revealedPosition } from "#src/text/revealKey.ts";

describe("revealedPosition", () => {
  test("reads a one-based line:column key as a zero-based position", () => {
    assert.deepEqual(revealedPosition("12:5"), { line: 11, column: 4 });
  });

  test("is null for any other key", () => {
    assert.equal(revealedPosition("hero"), null);
    assert.equal(revealedPosition("12"), null);
    assert.equal(revealedPosition("12:5:1"), null);
  });
});
