// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  isModified,
  lockHolder,
  splitPeerChips
} from "../../src/field/predicates.ts";
import { Mixed } from "../../src/field/mixed.ts";
import type { PresencePeer } from "../../src/peer/PresencePeer.ts";

function peer(
  clientId: string,
  self = false
): PresencePeer {
  return {
    clientId,
    displayName: clientId,
    color: "oklch(60% 0.16 0)",
    self
  };
}

describe("Field.isModified", () => {
  test("compares the value with its default, falsy ones included", () => {
    for (const [value, fallback, modified] of [
      [12, 12, false],
      [13, 12, true],
      [0, 0, false],
      [0, 1, true],
      ["", "a", true]
    ]) {
      assert.equal(isModified(value, fallback, Object.is), modified);
    }
  });

  test("is never modified without a default, and always when Mixed with one", () => {
    assert.equal(isModified(12, undefined, Object.is), false);
    assert.equal(isModified<number>(Mixed, undefined, Object.is), false);
    assert.equal(isModified<number>(Mixed, 12, Object.is), true);
  });

  test("compares objects with the supplied comparator", () => {
    const fallback = { x: 1 };
    function sameX(
      a: { x: number; },
      b: { x: number; }
    ): boolean {
      return a.x === b.x;
    }

    assert.equal(isModified({ x: 1 }, fallback, Object.is), true);
    assert.equal(isModified({ x: 1 }, fallback, sameX), false);
    assert.equal(isModified({ x: 2 }, fallback, sameX), true);
  });
});

test("Field.lockHolder is a remote editor, never while the local peer edits", () => {
  assert.equal(lockHolder([peer("ada"), peer("linus")])?.clientId, "ada");
  assert.equal(lockHolder([peer("me", true), peer("ada")]), null);
  assert.equal(lockHolder([]), null);
});

test("Field.splitPeerChips shows remote peers up to the limit and counts the rest", () => {
  const remote = ["a", "b", "c", "d", "e"].map((id) => peer(id));
  const cases: [peers: PresencePeer[], shown: number, overflow: number][] = [
    [[peer("me", true)], 0, 0],
    [remote.slice(0, 2), 2, 0],
    [[peer("me", true), ...remote.slice(0, 3)], 3, 0],
    [remote, 3, 2]
  ];
  for (const [peers, count, overflow] of cases) {
    const split = splitPeerChips(peers, 3);

    assert.deepEqual(split.shown, remote.slice(0, count));
    assert.equal(split.overflow, overflow);
  }
});
