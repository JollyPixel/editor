// Import Node.js Dependencies
import {
  after,
  before,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  decodeBase64,
  encodeBase64,
  encodeBase64Url
} from "#src/index.ts";

// CONSTANTS
const kNativeOwners = {
  Buffer: globalThis,
  fromBase64: Uint8Array,
  toBase64: Uint8Array.prototype
};

for (const missing of [
  ["toBase64"],
  ["fromBase64", "toBase64"],
  ["fromBase64", "toBase64", "Buffer"]
] as const) {
  describe(`base64 without [${missing}]`, () => {
    const natives = missing.map((name) => {
      const owner = kNativeOwners[name];

      return [owner, name, Reflect.get(owner, name)] as const;
    });
    before(() => {
      assert.equal(typeof Reflect.get(Uint8Array, "fromBase64"), "function");
      natives.forEach(([owner, name]) => Reflect.deleteProperty(owner, name));
    });
    after(() => natives.forEach(([owner, name, native]) => Reflect.set(owner, name, native)));

    test("round-trips bytes past one encoding chunk, and a view over them", () => {
      const bytes = Uint8Array.from({ length: 0x8000 * 2 + 3 }, (_, index) => index % 256);

      assert.deepEqual(decodeBase64(encodeBase64(bytes)), bytes);
      assert.equal(encodeBase64(bytes.subarray(1, 4)), "AQID");
    });

    test("decodes padded text and refuses malformed text", () => {
      assert.deepEqual(decodeBase64("AQ=="), Uint8Array.of(1));
      assert.deepEqual(decodeBase64("AQI="), Uint8Array.of(1, 2));
      for (const text of ["AQI", "AQ I", "AQID    ", "A=QI", "A===", "AQI*", "AQ-_"]) {
        assert.equal(decodeBase64(text), null, text);
      }
    });
  });
}

test("encodeBase64Url uses the URL alphabet without padding", () => {
  assert.equal(encodeBase64Url(Uint8Array.of(0xfb, 0xff, 0xbf)), "-_-_");
  assert.equal(encodeBase64Url(Uint8Array.of(1)), "AQ");
});
