// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { parseJsonObject } from "#src/index.ts";

test("parseJsonObject returns the parsed object, or an empty one for anything else", () => {
  assert.deepEqual(parseJsonObject("{\"size\":4}"), { size: 4 });
  for (const text of [null, "", "{", "[1]", "null", "4"]) {
    assert.deepEqual(parseJsonObject(text), {}, String(text));
  }
});
