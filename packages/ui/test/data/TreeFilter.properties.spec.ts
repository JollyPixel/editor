// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import { TreeFilter } from "../../src/data/tree/TreeFilter.ts";
import { TreeSnapshot } from "../../src/data/tree/model.ts";
import { SearchQuery } from "../../src/search/SearchQuery.ts";
import {
  FOREST,
  idsInOrder,
  walk
} from "../helpers/tree/forest.ts";

// CONSTANTS
const kQuery = fc
  .string({
    unit: fc.constantFrom("a", "b", "c", "e", "A", " "),
    maxLength: 2
  })
  .map((text) => new SearchQuery(text));

describe("TreeFilter properties", () => {
  test("a node is kept exactly when it, an ancestor or a descendant matches, and hidden otherwise", () => {
    fc.assert(
      fc.property(FOREST, kQuery, ({ nodes, ids }, query) => {
        fc.pre(!query.isEmpty);
        const filter = new TreeFilter(nodes, query);
        const snapshot = new TreeSnapshot(nodes);
        const hits = new Set(ids.filter((id) => {
          const node = snapshot.node(id);
          assert.ok(node);

          return query.matches(node.label);
        }));
        const kept = new Set(idsInOrder(filter.nodes));
        for (const id of ids) {
          const related = snapshot.ancestorChain(id).some((ancestor) => hits.has(ancestor)) ||
            [...hits].some((hit) => snapshot.isSelfOrDescendant(id, hit));

          assert.strictEqual(kept.has(id), related, `${id} kept`);
          assert.strictEqual(filter.hides(id), !related, `${id} hidden`);
          assert.strictEqual(filter.matches.has(id), hits.has(id), `${id} match`);
        }
      })
    );
  });

  test("the kept nodes keep their order and parents, and branches holding a hit stay open", () => {
    fc.assert(
      fc.property(FOREST, kQuery, ({ nodes }, query) => {
        fc.pre(!query.isEmpty);
        const filter = new TreeFilter(nodes, query);
        const kept = idsInOrder(filter.nodes);
        const original = new TreeSnapshot(nodes);

        assert.deepEqual(idsInOrder(nodes).filter((id) => kept.includes(id)), kept);
        for (const { node, parentId } of walk(filter.nodes)) {
          assert.strictEqual(original.parentId(node.id), parentId);
          const holdsHit = (node.children ?? []).some((child) => kept.includes(child.id) &&
            idsInOrder([child]).some((id) => filter.matches.has(id)));
          if (holdsHit) {
            assert.strictEqual(node.collapsible, false, `${node.id} should be forced open`);
          }
        }
      })
    );
  });

  test("an empty query keeps the very same nodes", () => {
    fc.assert(
      fc.property(FOREST, ({ nodes }) => {
        assert.strictEqual(new TreeFilter(nodes, SearchQuery.EMPTY).nodes, nodes);
      })
    );
  });
});
