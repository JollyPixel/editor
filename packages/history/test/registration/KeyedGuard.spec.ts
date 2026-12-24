// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { KeyedGuard } from "#src/index.ts";

describe("KeyedGuard", () => {
  test("lists each guarded key once and reads it with its last entry", () => {
    let value = 1;
    const guard = new KeyedGuard([
      { key: "a", read: () => 0 },
      { key: "b", read: () => undefined },
      { key: "a", read: () => value }
    ]);
    const captured = guard.capture();

    assert.deepEqual([...guard.keys], ["a", "b"]);
    assert.equal(guard.same(captured), true);
    value = 2;
    assert.equal(guard.same(captured), false);
  });
});
