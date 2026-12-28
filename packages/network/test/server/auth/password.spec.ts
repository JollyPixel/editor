// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import {
  hashPassword,
  setPasswordHashing,
  verifyPassword
} from "#src/node.ts";

// CONSTANTS
const kPassword = "correct horse";
const kProductionHash = {
  salt: Buffer.from("jolly-pixel-salt"),
  digest: Buffer.from(
    "674aeedd09866c51eebe18190a6d6d58f63a4a17fb7eae29ff613d0527711dc9",
    "hex"
  )
};

describe("password hashing", () => {
  it("keeps the production cost that stored passwords were hashed with", async(t) => {
    t.after(() => setPasswordHashing("weak"));
    assert.equal(await verifyPassword(kPassword, kProductionHash), false);

    setPasswordHashing("production");

    assert.equal(await verifyPassword(kPassword, kProductionHash), true);
  });

  it("salts every hash and refuses another password", async() => {
    const hash = await hashPassword(kPassword);

    assert.notDeepEqual((await hashPassword(kPassword)).digest, hash.digest);
    assert.equal(await verifyPassword(kPassword, hash), true);
    assert.equal(await verifyPassword("wrong horse", hash), false);
  });
});
