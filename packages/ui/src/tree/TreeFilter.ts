// Import Internal Dependencies
import type { TreeNode } from "./contract.ts";
import type {
  SearchMatch,
  SearchQuery
} from "../core/search/SearchQuery.ts";

interface KeptNode<TData> {
  node: TreeNode<TData>;
  hit: boolean;
}

interface KeptList<TData> {
  nodes: TreeNode<TData>[];
  hit: boolean;
}

interface FilterOutcome {
  matches: Map<string, Readonly<SearchMatch>>;
  hidden: Set<string>;
}

export class TreeFilter<TData = unknown> {
  readonly query: SearchQuery;
  readonly nodes: readonly TreeNode<TData>[];
  readonly matches: ReadonlyMap<string, Readonly<SearchMatch>>;
  readonly #hidden: ReadonlySet<string>;

  constructor(
    nodes: readonly TreeNode<TData>[],
    query: SearchQuery
  ) {
    const outcome: FilterOutcome = {
      matches: new Map(),
      hidden: new Set()
    };
    this.query = query;
    this.matches = outcome.matches;
    this.#hidden = outcome.hidden;
    this.nodes = query.isEmpty ?
      nodes :
      keepMatching(nodes, query, outcome, false).nodes;
    Object.freeze(this);
  }

  hides(
    id: string
  ): boolean {
    return this.#hidden.has(id);
  }
}

function keepMatching<TData>(
  list: readonly TreeNode<TData>[],
  query: SearchQuery,
  outcome: FilterOutcome,
  keepAll: boolean
): KeptList<TData> {
  const nodes: TreeNode<TData>[] = [];
  let hit = false;
  for (const node of list) {
    const kept = keepNode(node, query, outcome, keepAll);
    if (kept !== null) {
      nodes.push(kept.node);
      hit ||= kept.hit;
    }
  }

  return {
    nodes,
    hit
  };
}

function keepNode<TData>(
  node: TreeNode<TData>,
  query: SearchQuery,
  outcome: FilterOutcome,
  keepAll: boolean
): KeptNode<TData> | null {
  const match = query.rangeIn(node.label);
  if (match !== null) {
    outcome.matches.set(node.id, Object.freeze(match));
  }

  const children = keepMatching(
    node.children ?? [],
    query,
    outcome,
    keepAll || match !== null
  );
  if (children.hit) {
    return {
      node: {
        ...node,
        collapsible: false,
        children: children.nodes
      },
      hit: true
    };
  }

  if (match === null && !keepAll) {
    outcome.hidden.add(node.id);

    return null;
  }

  return {
    node,
    hit: match !== null
  };
}
