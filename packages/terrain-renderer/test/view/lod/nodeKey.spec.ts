// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { nodeKey, pointKey } from "#src/view/lod/nodeKey.ts";

describe("nodeKey", () => {
  test("nodes that differ by position, size or level never share a key", () => {
    const keys = new Set<number>();
    let count = 0;
    for (const x of [-4096, -32, 0, 32, 4096]) {
      for (const z of [-1024, 0, 16, 1024]) {
        for (const size of [16, 32, 1024]) {
          for (const level of [0, 1, 5]) {
            keys.add(nodeKey(x, z, size, level));
            count++;
          }
        }
      }
    }

    assert.equal(keys.size, count);
  });

  test("a point key swaps neither axis", () => {
    assert.notEqual(pointKey(32, 64), pointKey(64, 32));
    assert.equal(pointKey(32, 64), pointKey(32, 64));
  });
});
