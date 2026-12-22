// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { TreeSnapshot } from "../../src/tree/model.ts";
import {
  TreeReparent,
  type ReparentMove
} from "../../src/tree/TreeReparent.ts";
import type {
  TreeDropWhere,
  TreeNode
} from "../../src/tree/contract.ts";
import {
  FOREST,
  idsInOrder,
  shape,
  type Forest
} from "../helpers/tree/forest.ts";

// CONSTANTS
interface DropCase extends Forest {
  movedIds: string[];
  targetId: string;
  where: TreeDropWhere;
}

const kDrop: fc.Arbitrary<DropCase> = FOREST.chain((tree) => {
  const parents = [null, ...tree.ids];

  return fc
    .record({
      parent: fc.constantFrom(...parents),
      picks: fc.array(fc.nat(), { minLength: 1, maxLength: 4 }),
      target: fc.constantFrom(...tree.ids),
      where: fc.constantFrom<TreeDropWhere>("above", "inside", "below")
    })
    .map(({ parent, picks, target, where }) => {
      const siblings = parent === null ?
        tree.nodes :
        new TreeSnapshot(tree.nodes).node(parent)?.children ?? [];
      const movedIds = siblings.length === 0 ?
        [target] :
        [...new Set(picks.map((pick) => siblings[pick % siblings.length].id))];

      return {
        ...tree,
        movedIds,
        targetId: target,
        where
      };
    });
});

function subtreeIds(
  nodes: readonly TreeNode[],
  id: string
): string[] {
  const node = new TreeSnapshot(nodes).node(id);

  return node === null ? [] : idsInOrder([node]);
}

function applyMoves(
  nodes: readonly TreeNode[],
  moves: readonly ReparentMove[]
): TreeNode[] {
  let result = structuredClone(nodes) as TreeNode[];
  for (const move of moves) {
    const node = new TreeSnapshot(result).node(move.id);
    assert.ok(node);
    result = attach(detach(result, move.id), null, move, node);
  }

  return result;
}

function detach(
  list: readonly TreeNode[],
  id: string
): TreeNode[] {
  return list
    .filter((candidate) => candidate.id !== id)
    .map((candidate) => (candidate.children === undefined ?
      candidate :
      {
        ...candidate,
        children: detach(candidate.children, id)
      }));
}

function attach(
  list: readonly TreeNode[],
  parentId: string | null,
  move: ReparentMove,
  node: TreeNode
): TreeNode[] {
  const placed = parentId === move.parentId ?
    insertBefore(list, node, move.beforeId) :
    list;

  return placed.map((candidate) => {
    if (candidate.children === undefined && candidate.id !== move.parentId) {
      return candidate;
    }

    return {
      ...candidate,
      children: attach(candidate.children ?? [], candidate.id, move, node)
    };
  });
}

function insertBefore(
  list: readonly TreeNode[],
  node: TreeNode,
  beforeId: string | undefined
): TreeNode[] {
  const index = beforeId === undefined ?
    list.length :
    list.findIndex((candidate) => candidate.id === beforeId);

  return [...list.slice(0, index), node, ...list.slice(index)];
}

describe("TreeReparent properties", () => {
  test("a refused drop returns the very same nodes", () => {
    fc.assert(
      fc.property(kDrop, (drop) => {
        fc.pre(!new TreeReparent(drop).allowed);

        assert.strictEqual(new TreeReparent(drop).nodes(), drop.nodes);
      })
    );
  });

  test("a drop keeps every node once, moved subtrees whole, and the other nodes in order", () => {
    fc.assert(
      fc.property(kDrop, (drop) => {
        fc.pre(new TreeReparent(drop).allowed);
        const before = structuredClone(drop.nodes);
        const next = new TreeReparent(drop).nodes();
        const moved = new Set(drop.movedIds.flatMap((id) => subtreeIds(drop.nodes, id)));

        assert.deepEqual(drop.nodes, before, "the input was mutated");
        assert.deepEqual(idsInOrder(next).toSorted(), drop.ids.toSorted());
        for (const id of drop.movedIds) {
          assert.deepEqual(subtreeIds(next, id), subtreeIds(drop.nodes, id), `${id} lost descendants`);
        }
        assert.deepEqual(
          idsInOrder(next).filter((id) => !moved.has(id)),
          idsInOrder(drop.nodes).filter((id) => !moved.has(id))
        );
      })
    );
  });

  test("the moved nodes land together, in order, right where the drop points", () => {
    fc.assert(
      fc.property(kDrop, (drop) => {
        fc.pre(new TreeReparent(drop).allowed);
        const next = new TreeReparent(drop).nodes();
        const snapshot = new TreeSnapshot(next);
        const target = snapshot.node(drop.targetId);
        assert.ok(target);
        const parentId = drop.where === "inside" ? drop.targetId : snapshot.parentId(drop.targetId) ?? null;
        const level = parentId === null ? next : snapshot.node(parentId)?.children;
        assert.ok(level);
        const siblings = level.map((node) => node.id);
        const first = siblings.indexOf(drop.movedIds[0]);

        assert.deepEqual(siblings.slice(first, first + drop.movedIds.length), drop.movedIds);
        if (drop.where === "inside") {
          assert.strictEqual(first + drop.movedIds.length, target.children?.length);
        }
        else if (drop.where === "above") {
          assert.strictEqual(siblings[first + drop.movedIds.length], drop.targetId);
        }
        else {
          assert.strictEqual(siblings[first - 1], drop.targetId);
        }
      })
    );
  });

  test("replaying the emitted moves on the old nodes gives the new nodes", () => {
    fc.assert(
      fc.property(kDrop, (drop) => {
        fc.pre(new TreeReparent(drop).allowed);

        assert.deepEqual(
          shape(applyMoves(drop.nodes, new TreeReparent(drop).moves())),
          shape(new TreeReparent(drop).nodes())
        );
      })
    );
  });
});
