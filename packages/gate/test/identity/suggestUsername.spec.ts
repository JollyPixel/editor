// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Username } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import { suggestUsername } from "../../src/index.ts";

describe("suggestUsername", () => {
  test("turns a provider's name into a username the studio accepts, or nothing", () => {
    for (const [name, expected] of [
      ["octocat", "octocat"],
      ["Ada Lovelace", "Ada-Lovelace"],
      ["  _-.José!", "José"],
      ["Ｆｕｌｌｗｉｄｔｈ", "Fullwidth"],
      ["x".repeat(40), "x".repeat(32)],
      ["!", ""],
      ["a", ""]
    ]) {
      const suggested = suggestUsername(name);

      assert.equal(suggested, expected, name);
      if (suggested !== "") {
        assert.equal(Username.parse(suggested).value, suggested);
      }
    }
  });
});
