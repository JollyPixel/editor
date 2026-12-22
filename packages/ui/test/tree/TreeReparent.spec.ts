// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { TreeSnapshot } from "../../src/tree/model.ts";
import {
  TreeReparent,
  type TreeReparentOptions
} from "../../src/tree/TreeReparent.ts";
import type {
  JollyReparentDetail,
  TreeDropWhere
} from "../../src/tree/contract.ts";
import { reparentTree } from "../fixtures/tree.ts";

function drop(
  movedIds: string[],
  where: TreeDropWhere,
  targetId: string
): TreeReparentOptions<unknown> {
  return {
    nodes: reparentTree(),
    movedIds,
    targetId,
    where
  };
}

describe("Data.TreeReparent.allowed", () => {
  const cases: [title: string, options: ReturnType<typeof drop>, allowed: boolean][] = [
    ["a node onto itself", drop(["a"], "below", "a"), false],
    ["a branch into its own descendant", drop(["a"], "inside", "a1"), false],
    ["a node onto a missing row", drop(["a"], "below", "gone"), false],
    ["a node inside a leaf, which becomes a branch", drop(["b"], "inside", "c"), true],
    ["several nodes past another one", drop(["b", "c"], "below", "a"), true]
  ];
  for (const [title, options, allowed] of cases) {
    test(`${allowed ? "allows" : "rejects"} dropping ${title}`, () => {
      assert.equal(new TreeReparent(options).allowed, allowed);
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

    assert.equal(new TreeReparent({ ...drop(["b"], "inside", "c"), accept: veto }).allowed, false);
    assert.equal(new TreeReparent({
      ...drop(["a"], "inside", "a1"),
      accept: () => assert.fail()
    }).allowed, false);
    assert.deepEqual(seen, [
      {
        movedIds: ["b"],
        targetId: "c",
        where: "inside"
      }
    ]);
  });
});

test("Data.TreeReparent.nodes leaves an empty children array on a branch it empties", () => {
  const nodes = new TreeReparent(drop(["a1", "a2"], "above", "b")).nodes();
  const snapshot = new TreeSnapshot(nodes);

  assert.deepEqual(snapshot.node("a")?.children, []);
  assert.equal(snapshot.parentId("a1"), null);
  assert.equal(snapshot.isSelfOrDescendant("a", "a1"), false);
});

describe("Data.TreeReparent.moves", () => {
  test("moves each node last-first, before a sibling already in place", () => {
    assert.deepEqual(new TreeReparent(drop(["b", "c"], "above", "a1")).moves(), [
      { id: "c", parentId: "a", beforeId: "a1" },
      { id: "b", parentId: "a", beforeId: "c" }
    ]);
  });

  test("lands a node last without a sibling after it, and gives no moves when refused", () => {
    assert.deepEqual(new TreeReparent(drop(["c"], "inside", "a")).moves(), [{ id: "c", parentId: "a" }]);
    assert.deepEqual(new TreeReparent(drop(["a"], "inside", "a1")).moves(), []);
  });
});
