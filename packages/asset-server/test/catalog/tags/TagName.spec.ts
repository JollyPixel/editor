// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  InvalidTagNameError,
  TagName
} from "#src/index.ts";

describe("TagName", () => {
  test("parses letters, digits and separators up to 64 characters", () => {
    for (const name of ["v1", "1.0.0", "First_pass-2", "a".repeat(64)]) {
      assert.strictEqual(String(TagName.parse(name).unwrap()), name);
    }
    for (const name of ["", "-v1", ".v1", "has space", "restore/3", "history/3", "a".repeat(65)]) {
      assert.ok(TagName.parse(name).val instanceof InvalidTagNameError, `"${name}"`);
    }
  });

  test("restore and history points are reserved names after their event version", () => {
    const restore = TagName.restorePoint(12).value;
    const history = TagName.historyPoint(7).value;
    const names = [restore, history, "v1"];

    assert.deepEqual(names, ["restore/12", "history/7", "v1"]);
    assert.deepEqual(names.map(TagName.isRestorePoint), [true, false, false]);
    assert.deepEqual(names.map(TagName.isHistoryPoint), [false, true, false]);
    assert.deepEqual(names.map(TagName.isReserved), [true, true, false]);
  });
});
