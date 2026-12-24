// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";
import { crc32 as zlibCrc32 } from "node:zlib";

// Import Internal Dependencies
import { crc32 } from "#src/png/crc32.ts";

test("crc32 matches zlib on unaligned views, for every length around the 8-byte block size", () => {
  const bytes = Uint8Array.from(
    { length: 70_003 },
    (_, index) => (index * 2_654_435_761) >>> 24
  ).subarray(3);

  for (const length of [...Array.from({ length: 41 }).keys(), bytes.length]) {
    const slice = bytes.subarray(0, length);

    assert.equal(crc32(slice), zlibCrc32(slice), `length ${length}`);
  }
});
