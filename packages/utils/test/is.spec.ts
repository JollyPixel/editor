// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { is } from "#src/index.ts";

describe("is", () => {
  test("object accepts arrays and class instances but not null", () => {
    assert.equal(is.object([]), true);
    assert.equal(is.object(new Map()), true);
    assert.equal(is.object(null), false);
    assert.equal(is.object("text"), false);
  });

  test("plainObject accepts object literals and null-prototype objects only", () => {
    assert.equal(is.plainObject({ x: 1 }), true);
    assert.equal(is.plainObject(Object.create(null)), true);
    for (const value of [null, undefined, [], new Date(), "{}"]) {
      assert.equal(is.plainObject(value), false, JSON.stringify(value));
    }
  });

  test("member accepts listed values only", () => {
    const modes = ["light", "dark", "auto"];

    assert.equal(is.member("dark", modes), true);
    assert.equal(is.member("Dark", modes), false);
    assert.equal(is.member(null, modes), false);
    assert.equal(is.member("1", [1]), false);
  });
});
