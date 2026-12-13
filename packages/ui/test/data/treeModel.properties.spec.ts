// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import {
  TreeSnapshot,
  isOpen,
  resolveSelection
} from "../../src/data/tree/model.ts";
import type { TreeNode } from "../../src/data/tree/contract.ts";
import {
  FOREST,
  walk
} from "../helpers/tree/forest.ts";

function visibleIds(
  nodes: readonly TreeNode[],
  expanded: ReadonlySet<string>
): string[] {
  return nodes.flatMap((node) => [
    node.id,
    ...(node.children !== undefined && isOpen(node, expanded) ? visibleIds(node.children, expanded) : [])
  ]);
}

describe("TreeSnapshot properties", () => {
  test("the visible rows are the nodes under open branches, in depth-first order", () => {
    fc.assert(
      fc.property(FOREST, ({ nodes, expanded }) => {
        const rows = new TreeSnapshot(nodes, expanded).visibleRows;

        assert.deepEqual(rows.map((row) => row.node.id), visibleIds(nodes, expanded));
      })
    );
  });

  test("every node knows its parent, depth, sibling position and ancestor chain", () => {
    fc.assert(
      fc.property(FOREST, ({ nodes, expanded }) => {
        const snapshot = new TreeSnapshot(nodes, expanded);
        for (const { node, parentId, depth } of walk(nodes)) {
          const chain = snapshot.ancestorChain(node.id);
          const placement = snapshot.placement(node.id);
          assert.ok(placement);

          assert.strictEqual(snapshot.parentId(node.id), parentId);
          assert.strictEqual(snapshot.row(node.id)?.depth, depth);
          assert.strictEqual(chain.length, depth + 1);
          assert.strictEqual(chain.at(-1), node.id);
          assert.strictEqual(chain.at(-2) ?? null, parentId);
          assert.ok(placement.position >= 1 && placement.position <= placement.size);
        }
      })
    );
  });

  test("a node descends from exactly the ids of its ancestor chain", () => {
    fc.assert(
      fc.property(FOREST, fc.nat(), fc.nat(), ({ nodes, ids }, a, b) => {
        const snapshot = new TreeSnapshot(nodes);
        const ancestor = ids[a % ids.length];
        const id = ids[b % ids.length];

        assert.strictEqual(
          snapshot.isSelfOrDescendant(ancestor, id),
          snapshot.ancestorChain(id).includes(ancestor)
        );
      })
    );
  });
});

describe("resolveSelection properties", () => {
  const kClick = fc.record({
    clicked: fc.nat(),
    anchor: fc.option(fc.nat(), { nil: null }),
    current: fc.array(fc.nat(), { maxLength: 4 }),
    shiftKey: fc.boolean(),
    ctrlKey: fc.boolean(),
    multiple: fc.boolean(),
    requireSelection: fc.boolean()
  });

  test("a plain click, or any click in single mode, selects only the clicked row", () => {
    fc.assert(
      fc.property(FOREST, kClick, ({ nodes, expanded }, click) => {
        const rows = new TreeSnapshot(nodes, expanded).visibleRows;
        fc.pre(!click.multiple || (!click.shiftKey && !click.ctrlKey));
        const clickedId = rows[click.clicked % rows.length].node.id;

        assert.deepEqual(resolveSelection({
          rows,
          clickedId,
          current: click.current.map((index) => rows[index % rows.length].node.id),
          anchorId: null,
          shiftKey: click.shiftKey,
          ctrlKey: click.ctrlKey,
          multiple: click.multiple
        }), {
          selected: [clickedId],
          anchorId: clickedId
        });
      })
    );
  });

  test("a selection holds each row once, under one parent, and never empties when required", () => {
    fc.assert(
      fc.property(FOREST, fc.array(kClick, { minLength: 1, maxLength: 12 }), (
        { nodes, expanded },
        clicks
      ) => {
        const rows = new TreeSnapshot(nodes, expanded).visibleRows;
        let selected: string[] = [];
        let anchorId: string | null = null;
        for (const click of clicks) {
          const result = resolveSelection({
            rows,
            clickedId: rows[click.clicked % rows.length].node.id,
            current: selected,
            anchorId,
            shiftKey: click.shiftKey,
            ctrlKey: click.ctrlKey,
            multiple: true,
            requireSelection: true
          });
          selected = result.selected;
          anchorId = result.anchorId;
          const parents = new Set(selected.map((id) => rows.find((row) => row.node.id === id)?.parentId));

          assert.strictEqual(new Set(selected).size, selected.length, `duplicates in ${selected}`);
          assert.ok(parents.size <= 1, `${selected} spans parents`);
          assert.ok(selected.length > 0);
        }
      })
    );
  });

  test("ctrl clicking a row twice gives back the selection it started from", () => {
    fc.assert(
      fc.property(FOREST, fc.nat(), fc.array(fc.nat(), { maxLength: 4 }), (
        { nodes, expanded },
        clicked,
        picks
      ) => {
        const rows = new TreeSnapshot(nodes, expanded).visibleRows;
        const clickedRow = rows[clicked % rows.length];
        const siblings = rows.filter((row) => row.parentId === clickedRow.parentId);
        const current = [...new Set(picks.map((index) => siblings[index % siblings.length].node.id))]
          .filter((id) => id !== clickedRow.node.id);
        const options = {
          rows,
          clickedId: clickedRow.node.id,
          shiftKey: false,
          ctrlKey: true,
          multiple: true
        };
        const once = resolveSelection({
          ...options,
          current,
          anchorId: current[0] ?? null
        });
        const twice = resolveSelection({
          ...options,
          current: once.selected,
          anchorId: once.anchorId
        });

        assert.deepEqual(twice.selected, current);
      })
    );
  });
});
