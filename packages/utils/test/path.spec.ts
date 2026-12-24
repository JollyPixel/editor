// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { fileExtension } from "#src/index.ts";

test("fileExtension reads the lowercase extension of the file name", () => {
  for (const [path, expected] of [
    ["hero.png", ".png"],
    ["Hero.PNG", ".png"],
    ["sprites/hero.sheet.png", ".png"],
    ["v1.2/readme", ""],
    ["noextension", ""],
    [".gitignore", ""]
  ]) {
    assert.equal(fileExtension(path), expected, path);
  }
});
