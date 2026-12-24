// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { sha256Hex } from "#src/index.ts";

describe("sha256Hex", () => {
  test("hashes a view over a larger buffer, shared or not", async() => {
    for (const buffer of [new ArrayBuffer(7), new SharedArrayBuffer(7)]) {
      const view = new Uint8Array(buffer, 1, 5);
      view.set(new TextEncoder().encode("hello"));

      assert.equal(
        await sha256Hex(view),
        "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
        buffer.constructor.name
      );
    }
  });
});
