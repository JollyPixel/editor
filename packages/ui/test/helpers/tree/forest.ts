// Import Third-party Dependencies
import fc from "fast-check";

// Import Internal Dependencies
import type { TreeNode } from "../../../src/data/tree/contract.ts";

export interface Forest {
  nodes: TreeNode[];
  ids: string[];
  expanded: Set<string>;
}

export interface WalkedNode {
  node: TreeNode;
  parentId: string | null;
  depth: number;
}

interface NodeSeed {
  parent: number;
  label: string;
  leafChildren: boolean;
  fixedOpen: boolean;
  expanded: boolean;
}

// CONSTANTS
const kLabel = fc.string({
  unit: fc.constantFrom("a", "b", "c", "A", "é", " "),
  minLength: 1,
  maxLength: 4
});
const kSeed: fc.Arbitrary<NodeSeed> = fc.record({
  parent: fc.nat(),
  label: kLabel,
  leafChildren: fc.boolean(),
  fixedOpen: fc.boolean(),
  expanded: fc.boolean()
});

export const FOREST: fc.Arbitrary<Forest> = fc
  .array(kSeed, { minLength: 1, maxLength: 14 })
  .map((seeds) => {
    const nodes: TreeNode[] = seeds.map((seed, index) => {
      return {
        id: `n${index}`,
        label: seed.label
      };
    });
    const roots: TreeNode[] = [];
    seeds.forEach((seed, index) => {
      const parent = index === 0 ? -1 : (seed.parent % (index + 1)) - 1;
      if (parent === -1) {
        roots.push(nodes[index]);

        return;
      }

      const owner = nodes[parent];
      owner.children = [...owner.children ?? [], nodes[index]];
    });
    seeds.forEach((seed, index) => {
      const node = nodes[index];
      if (node.children === undefined && seed.leafChildren) {
        node.children = [];
      }
      if (seed.fixedOpen && node.children !== undefined) {
        node.collapsible = false;
      }
    });

    return {
      nodes: roots,
      ids: nodes.map((node) => node.id),
      expanded: new Set(seeds.flatMap((seed, index) => (seed.expanded ? [`n${index}`] : [])))
    };
  });

export function* walk(
  nodes: readonly TreeNode[],
  parentId: string | null = null,
  depth = 0
): IterableIterator<WalkedNode> {
  for (const node of nodes) {
    yield {
      node,
      parentId,
      depth
    };
    yield* walk(node.children ?? [], node.id, depth + 1);
  }
}

export function idsInOrder(
  nodes: readonly TreeNode[]
): string[] {
  return Array.from(walk(nodes), ({ node }) => node.id);
}

export function shape(
  nodes: readonly TreeNode[]
): unknown {
  return nodes.map((node) => (node.children === undefined ? node.id : [node.id, shape(node.children)]));
}
