// Import Node.js Dependencies
import assert from "node:assert/strict";
import { test } from "node:test";

// Import Internal Dependencies
import { mulberry32 } from "../src/index.ts";

test("mulberry32 should yield a fixed sequence within [0, 1) for each seed", () => {
  for (const [seed, expected] of [
    [42, [0.6011037519201636, 0.44829055899754167, 0.8524657934904099]],
    [undefined, [0.3588899802416563, 0.10590326134115458, 0.675290479324758]]
  ] as const) {
    assert.deepEqual(Array.from({ length: 3 }, mulberry32(seed)), expected);
  }
});
