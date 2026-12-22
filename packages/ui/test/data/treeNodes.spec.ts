// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  hasChildren,
  isExpandable,
  TreeSnapshot
} from "../../src/data/tree/model.ts";
import type { TreeNode } from "../../src/data/tree/contract.ts";
import {
  OWNER_TREE,
  TREE
} from "../fixtures/tree.ts";

test("Data.hasChildren and isExpandable tell leaves, empty branches and branches apart", () => {
  const cases: [node: TreeNode, hasChildren: boolean, isExpandable: boolean][] = [
    [{ id: "b", label: "B" }, false, false],
    [{ id: "a", label: "A", children: [] }, true, false],
    [TREE[0], true, true],
    [{ ...TREE[0], collapsible: false }, true, false]
  ];
  for (const [node, branch, expandable] of cases) {
    assert.equal(hasChildren(node), branch);
    assert.equal(isExpandable(node), expandable);
  }
});

describe("Data.TreeSnapshot", () => {
  test("indexes structure, ancestry, visibility, and stable order together", () => {
    const snapshot = new TreeSnapshot(TREE, new Set(["a", "a2"]));

    assert.equal(snapshot.node("a2a")?.label, "A2A");
    assert.equal(snapshot.parentId("a2a"), "a2");
    assert.deepEqual(snapshot.ancestorChain("a2a"), ["a", "a2", "a2a"]);
    assert.deepEqual(snapshot.ancestorChain("missing"), ["missing"]);
    assert.equal(snapshot.isSelfOrDescendant("a", "a2a"), true);
    assert.equal(snapshot.isSelfOrDescendant("missing", "a"), false);
    assert.equal(snapshot.order("a2a"), 3);
    assert.deepEqual(snapshot.visibleRows.map((row) => row.node.id), ["a", "a1", "a2", "a2a", "b"]);
    assert.deepEqual(
      new TreeSnapshot(OWNER_TREE).visibleRows.map((row) => row.node.id),
      ["folder", "loose", "owner", "companion"]
    );
  });

  test("places each node among its siblings, collapsed or not", () => {
    const snapshot = new TreeSnapshot(TREE);

    assert.deepEqual(snapshot.placement("a"), { position: 1, size: 2, levelHasBranches: true });
    assert.deepEqual(snapshot.placement("b"), { position: 2, size: 2, levelHasBranches: true });
    assert.deepEqual(snapshot.placement("a2"), { position: 2, size: 2, levelHasBranches: true });
    assert.deepEqual(snapshot.placement("a2a"), { position: 1, size: 1, levelHasBranches: false });
    assert.equal(snapshot.placement("missing"), undefined);
  });

  test("indents a non-collapsible branch's children past its reserved toggle width", () => {
    const snapshot = new TreeSnapshot(OWNER_TREE);
    const alone = new TreeSnapshot(OWNER_TREE.slice(2));

    assert.equal(snapshot.row("file")?.indent, 1);
    assert.equal(snapshot.row("companion")?.indent, 2);
    assert.equal(snapshot.row("companion")?.depth, 1);
    assert.equal(alone.row("companion")?.indent, 1);
  });

  test("indents a non-collapsible branch's children one step when every level reserves", () => {
    const snapshot = new TreeSnapshot(OWNER_TREE, new Set(), "tree");

    assert.equal(snapshot.row("file")?.indent, 1);
    assert.equal(snapshot.row("companion")?.indent, 1);
  });
});
