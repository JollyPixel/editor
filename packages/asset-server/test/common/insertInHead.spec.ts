// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { insertInHead } from "#src/common/insertInHead.ts";

describe("insertInHead", () => {
  test("writes the markup first in the head, else after the doctype, else first", () => {
    for (const [html, expected] of [
      ["<!doctype html><head lang=\"en\"></head>", "<!doctype html><head lang=\"en\">$&</head>"],
      ["<!DOCTYPE html><p>A</p>", "<!DOCTYPE html>$&<p>A</p>"],
      ["<header>A</header>", "$&<header>A</header>"]
    ]) {
      assert.equal(insertInHead(html, "$&"), expected);
    }
  });
});
