// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  asError,
  errorMessage
} from "#src/index.ts";

test("asError returns an Error as is and wraps anything else", () => {
  const error = new TypeError("boom");

  assert.equal(asError(error), error);
  assert.deepEqual(asError(42), new Error("42"));
});

test("errorMessage reads the message of an Error and stringifies anything else", () => {
  assert.equal(errorMessage(new Error("boom")), "boom");
  assert.equal(errorMessage("boom"), "boom");
  assert.equal(errorMessage(undefined), "undefined");
});
