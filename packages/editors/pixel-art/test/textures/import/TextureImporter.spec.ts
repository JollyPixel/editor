// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TextureImporter } from "../../../src/textures/import/TextureImporter.ts";

describe("TextureImporter.parsePolicy", () => {
  test("reads every import policy and refuses anything else", () => {
    assert.deepEqual(
      ["replace", "add", "ask", "Ask", "", null, undefined].map(TextureImporter.parsePolicy),
      ["replace", "add", "ask", null, null, null, null]
    );
  });
});
