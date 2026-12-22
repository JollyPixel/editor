// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  canDrop,
  findNode,
  findParentId,
  isSelfOrDescendant,
  resolveReparent,
  resolveReparentMoves,
  type ResolveReparentOptions
} from "../../src/data/tree/model.ts";
import type {
  JollyReparentDetail,
  TreeDropWhere
} from "../../src/data/tree/contract.ts";
import { reparentTree } from "../fixtures/tree.ts";

function drop(
  movedIds: string[],
  where: TreeDropWhere,
  targetId: string
): ResolveReparentOptions<unknown> {
  return {
    nodes: reparentTree(),
    movedIds,
    targetId,
    where
  };
}

describe("Data.canDrop", () => {
  const cases: [title: string, options: ReturnType<typeof drop>, allowed: boolean][] = [
    ["a node onto itself", drop(["a"], "below", "a"), false],
    ["a branch into its own descendant", drop(["a"], "inside", "a1"), false],
    ["a node inside a leaf, which becomes a branch", drop(["b"], "inside", "c"), true],
    ["several nodes past another one", drop(["b", "c"], "below", "a"), true]
  ];
  for (const [title, options, allowed] of cases) {
    test(`${allowed ? "allows" : "rejects"} dropping ${title}`, () => {
      assert.equal(canDrop(options), allowed);
    });
  }

  test("asks the domain veto about structurally valid drops only, and obeys it", () => {
    const seen: JollyReparentDetail[] = [];
    function veto(
      detail: JollyReparentDetail
    ): boolean {
      seen.push(detail);

      return false;
    }

    assert.equal(canDrop({ ...drop(["b"], "inside", "c"), accept: veto }), false);
    assert.equal(canDrop({ ...drop(["a"], "inside", "a1"), accept: () => assert.fail() }), false);
    assert.deepEqual(seen, [
      {
        movedIds: ["b"],
        targetId: "c",
        where: "inside"
      }
    ]);
  });
});

test("Data.resolveReparent leaves an empty children array on a branch it empties", () => {
  const nodes = resolveReparent(drop(["a1", "a2"], "above", "b"));

  assert.deepEqual(findNode(nodes, "a")?.children, []);
  assert.equal(findParentId(nodes, "a1"), null);
  assert.equal(isSelfOrDescendant(nodes, "a", "a1"), false);
});

describe("Data.resolveReparentMoves", () => {
  test("moves each node last-first, before a sibling already in place", () => {
    assert.deepEqual(resolveReparentMoves(drop(["b", "c"], "above", "a1")), [
      { id: "c", parentId: "a", beforeId: "a1" },
      { id: "b", parentId: "a", beforeId: "c" }
    ]);
  });

  test("lands a node last without a sibling after it, and gives no moves when refused", () => {
    assert.deepEqual(resolveReparentMoves(drop(["c"], "inside", "a")), [{ id: "c", parentId: "a" }]);
    assert.deepEqual(resolveReparentMoves(drop(["a"], "inside", "a1")), []);
  });
});
