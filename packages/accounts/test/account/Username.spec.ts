// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  InvalidUsernameError,
  Username
} from "#src/index.ts";

describe("Username.parse", () => {
  test("keeps the display casing and keys on the folded lowercase form", () => {
    for (const [input, value, key] of [
      ["  Alice.B-2  ", "Alice.B-2", "alice.b-2"],
      ["Ａｌｉｃｅ", "Alice", "alice"],
      ["Élodie", "Élodie", "élodie"],
      ["x".repeat(32), "x".repeat(32), "x".repeat(32)]
    ]) {
      const username = Username.parse(input);

      assert.deepEqual([username.value, username.key], [value, key]);
      assert.equal(`${username}`, value);
      assert.equal(JSON.stringify(username), JSON.stringify(value));
    }
  });

  test("refuses a wrong length, a leading symbol and other characters", () => {
    for (const input of ["a", "x".repeat(33), "-alice", "al ice", "alice!"]) {
      assert.throws(() => Username.parse(input), InvalidUsernameError, input);
    }
  });
});
