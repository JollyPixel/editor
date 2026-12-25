// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TextureName } from "../../src/textures/TextureName.ts";

describe("TextureName", () => {
  test("keeps the base name of a path without its last extension, or falls back to Texture", () => {
    for (const [path, name] of [
      ["grass_tiles.png", "grass_tiles"],
      ["hero.walk.webp", "hero.walk"],
      ["sprites/hero.png", "hero"],
      ["C:\\art\\hero.png", "hero"],
      [".hidden", ".hidden"],
      ["stone", "stone"],
      ["", "Texture"]
    ]) {
      assert.equal(String(TextureName.fromPath(path)), name, path);
    }
    assert.equal(new TextureName("").value, "Texture");
  });
});
