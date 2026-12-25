// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { ExpandedRows } from "#src/shared/ExpandedRows.ts";

describe("ExpandedRows", () => {
  test("opens, closes and toggles rows, with a new array only when they change", () => {
    const rows = new ExpandedRows();
    rows.reset(["a"]);
    const before = rows.ids;

    rows.expand("a");
    rows.toggle("a", true);
    rows.toggle("b", false);
    assert.equal(rows.ids, before);

    rows.toggle("b", true);
    rows.toggle("a");
    rows.toggle("c");
    assert.deepEqual(rows.ids, ["b", "c"]);
    assert.deepEqual(before, ["a"]);
  });
});
