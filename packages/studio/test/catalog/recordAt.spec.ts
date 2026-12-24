// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { recordAt } from "../../src/catalog/recordAt.ts";
import { record } from "../helpers/assets.ts";

describe("recordAt", () => {
  test("finds the record at a whole path whatever its case, else nothing", () => {
    const nested = record("a", "text", "docs/README.md");
    const readme = record("b", "text", "readme.MD");

    assert.equal(recordAt([nested, readme], "README.md"), readme);
    assert.equal(recordAt([nested, record("c", "text", "README.txt")], "README.md"), null);
  });
});
