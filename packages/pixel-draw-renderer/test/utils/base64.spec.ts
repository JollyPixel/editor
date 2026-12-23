// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { decodeBase64, encodeBase64 } from "#src/utils/base64.ts";

test("base64 falls back to btoa and atob without Buffer, past one chunk", () => {
  const bytes = Uint8Array.from({ length: 0x8000 + 5 }, (_, index) => index % 256);
  const expected = encodeBase64(bytes);
  const nodeBuffer = globalThis.Buffer;

  try {
    Object.assign(globalThis, { Buffer: undefined });
    assert.ok(encodeBase64(bytes) === expected);
    assert.deepEqual(decodeBase64(expected), bytes);
  }
  finally {
    Object.assign(globalThis, { Buffer: nodeBuffer });
  }
});
