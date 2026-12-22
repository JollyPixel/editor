// Import Internal Dependencies
import type {
  TreeDropAccept,
  TreeDropWhere,
  TreeNode
} from "./contract.ts";
import { TreeSnapshot } from "./model.ts";
import { TreeDrop } from "./TreeDrop.ts";

export interface TreeReparentOptions<TData> {
  nodes: TreeNode<TData>[];
  movedIds: string[];
  targetId: string;
  where: TreeDropWhere;
  accept?: TreeDropAccept | null;
}

export interface ReparentMove {
  id: string;
  parentId: string | null;
  beforeId?: string;
}

export class TreeReparent<TData = unknown> {
  readonly allowed: boolean;
  readonly #nodes: TreeNode<TData>[];
  readonly #movedIds: ReadonlySet<string>;
  readonly #targetId: string;
  readonly #where: TreeDropWhere;

  constructor(
    options: TreeReparentOptions<TData>
  ) {
    this.#nodes = options.nodes;
    this.#movedIds = new Set(options.movedIds);
    this.#targetId = options.targetId;
    this.#where = options.where;
    const snapshot = new TreeSnapshot(options.nodes);
    this.allowed = snapshot.node(options.targetId) !== null && new TreeDrop({
      snapshot,
      movedIds: options.movedIds,
      accept: options.accept
    }).allows(options.targetId, options.where);
  }

  nodes(): TreeNode<TData>[] {
    if (!this.allowed) {
      return this.#nodes;
    }

    const moved = new Map<string, TreeNode<TData>>();
    const remaining = this.#extract(this.#nodes, moved);

    return this.#insert(
      remaining,
      [...this.#movedIds].flatMap((id) => moved.get(id) ?? [])
    );
  }

  moves(): ReparentMove[] {
    if (!this.allowed) {
      return [];
    }

    const next = this.nodes();
    const snapshot = new TreeSnapshot(next);
    const [first] = this.#movedIds;
    const parentId = snapshot.parentId(first) ?? null;
    const siblings = parentId === null ? next : snapshot.node(parentId)?.children ?? [];
    const moves: ReparentMove[] = [];
    for (let index = siblings.length - 1; index >= 0; index--) {
      const { id } = siblings[index];
      const beforeId = siblings[index + 1]?.id;
      if (this.#movedIds.has(id)) {
        moves.push(beforeId === undefined ? { id, parentId } : { id, parentId, beforeId });
      }
    }

    return moves;
  }

  #extract(
    list: readonly TreeNode<TData>[],
    moved: Map<string, TreeNode<TData>>
  ): TreeNode<TData>[] {
    return list.flatMap((node) => {
      if (this.#movedIds.has(node.id)) {
        moved.set(node.id, node);

        return [];
      }
      if (node.children === undefined) {
        return [node];
      }

      return [{
        ...node,
        children: this.#extract(node.children, moved)
      }];
    });
  }

  #insert(
    list: readonly TreeNode<TData>[],
    moved: readonly TreeNode<TData>[]
  ): TreeNode<TData>[] {
    return list.flatMap((node) => {
      if (node.id !== this.#targetId) {
        return node.children === undefined ?
          [node] :
          [{
            ...node,
            children: this.#insert(node.children, moved)
          }];
      }

      switch (this.#where) {
        case "above":
          return [...moved, node];
        case "below":
          return [node, ...moved];
        default:
          return [{
            ...node,
            children: [
              ...node.children ?? [],
              ...moved
            ]
          }];
      }
    });
  }
}
