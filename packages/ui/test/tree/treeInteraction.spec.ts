// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { KeyboardMove } from "../../src/tree/KeyboardMove.ts";
import {
  idleTreeInteraction,
  resolveTreeKey,
  type TreeKeyAction
} from "../../src/tree/interaction.ts";
import {
  TreeSnapshot,
  type FlatTreeRow
} from "../../src/tree/model.ts";
import type { TreeNode } from "../../src/tree/contract.ts";

// CONSTANTS
const kNodes: TreeNode[] = [
  { id: "a", label: "A" },
  { id: "b", label: "B" },
  { id: "c", label: "C" },
  { id: "d", label: "D" }
];
const kRows = new TreeSnapshot(kNodes, new Set()).visibleRows;

function begin(
  rows: readonly FlatTreeRow[],
  selected: readonly string[],
  activeId: string
): KeyboardMove {
  const move = KeyboardMove.begin(rows, selected, activeId);
  assert.ok(move !== null);

  return move;
}

describe("KeyboardMove", () => {
  test("moves the current selection and skips its rows", () => {
    const started = begin(kRows, ["b", "c"], "b");

    assert.deepEqual({ ...started }, {
      kind: "keyboard-move",
      movedIds: ["b", "c"],
      cursorId: "a",
      where: "below"
    });
    assert.deepEqual({ ...started.step(kRows, 1) }, {
      ...started,
      cursorId: "d"
    });
  });

  test("keeps the cursor at an edge", () => {
    const started = begin(kRows, ["b"], "b");

    assert.equal(started.step(kRows, -1), started);
  });

  test("cycles all drop positions in both directions", () => {
    const started = begin(kRows, ["b"], "b");
    const right = started.cycle(1);

    assert.equal(right.where, "above");
    const left = right.cycle(-1);
    assert.equal(left.where, "below");
  });

  test("does not enter move mode when every row is selected", () => {
    assert.equal(KeyboardMove.begin(kRows, ["a", "b", "c", "d"], "a"), null);
  });

  test("keeps the cursor out of an open branch being moved", () => {
    const rows = new TreeSnapshot([
      {
        id: "folder",
        label: "Folder",
        children: [
          {
            id: "child",
            label: "Child"
          }
        ]
      },
      {
        id: "after",
        label: "After"
      }
    ], new Set(["folder"])).visibleRows;
    const started = begin(rows, [], "folder");

    assert.equal(started.cursorId, "after");
    assert.equal(started.step(rows, -1), started);
  });
});

describe("tree arrow keys on a non-collapsible branch", () => {
  const nodes: TreeNode[] = [
    {
      id: "folder",
      label: "Folder",
      children: [
        {
          id: "owner",
          label: "Owner",
          collapsible: false,
          children: [{ id: "companion", label: "Companion" }]
        }
      ]
    }
  ];
  const expanded = new Set(["folder", "owner"]);
  const rows = new TreeSnapshot(nodes, expanded).visibleRows;

  function keyOn(
    key: string,
    activeId: string
  ): TreeKeyAction | null {
    return resolveTreeKey({
      key,
      rows,
      activeId,
      interaction: idleTreeInteraction(),
      selected: [activeId],
      expanded,
      reorderable: false,
      renamableIds: new Set()
    });
  }

  test("ArrowRight selects the first child", () => {
    assert.deepEqual(keyOn("ArrowRight", "owner"), {
      kind: "select",
      id: "companion"
    });
  });

  test("ArrowLeft selects the parent instead of collapsing", () => {
    assert.deepEqual(keyOn("ArrowLeft", "owner"), {
      kind: "select",
      id: "folder"
    });
  });
});
