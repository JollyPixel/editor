// Import Third-party Dependencies
import type {
  BlockShapeJSON,
  ModelMaterialJSON,
  ModelNodeKind,
  ModelTreeReader
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import {
  blockNameClashMessage,
  nodeDisplayName
} from "./nodeNames.ts";

export type HierarchyNodeKind = ModelNodeKind;

export type HierarchyLock = boolean | "inherited";

export interface HierarchyNode {
  id: string;
  name: string;
  kind: HierarchyNodeKind;
  /**
   * `null` for a folder.
   */
  shape: BlockShapeJSON | null;
  /**
   * `null` for a block without a material and for a folder.
   */
  material: ModelMaterialJSON | null;
  /**
   * `true` on the node that holds the lock, `"inherited"` under it.
   */
  lock: HierarchyLock;
  /**
   * Set when the block shares its name with a sibling block.
   */
  nameClash?: string;
  children: HierarchyNode[];
}

export function buildHierarchyNodes(
  tree: ModelTreeReader
): HierarchyNode[] {
  const byParent = Map.groupBy(
    tree.nodes.values(),
    (node) => node.parentId
  );
  const clashes = tree.nodes.blockNameClashes();

  function build(
    parentId: string | null
  ): HierarchyNode[] {
    return (byParent.get(parentId) ?? []).map((node) => {
      const name = nodeDisplayName(node);

      return {
        id: node.id,
        name,
        kind: node.kind,
        shape: node.kind === "block" ? node.shape : null,
        material: node.kind === "block" && node.materialId !== undefined ?
          tree.materials.material(node.materialId) ?? null :
          null,
        lock: tree.nodes.holdsLock(node.id) ||
          (tree.nodes.isLocked(node.id) ? "inherited" : false),
        ...clashes.has(node.id) ?
          { nameClash: blockNameClashMessage(tree, node.id, name) } :
          {},
        children: build(node.id)
      };
    });
  }

  return build(null);
}

export function* blockIdsUnder(
  node: HierarchyNode
): IterableIterator<string> {
  for (const child of node.children) {
    if (child.kind === "block") {
      yield child.id;
    }
    yield* blockIdsUnder(child);
  }
}

export function* ownBlockIds(
  node: HierarchyNode
): IterableIterator<string> {
  if (node.kind === "block") {
    yield node.id;
  }
  else {
    yield* blockIdsUnder(node);
  }
}

export function* subtreeBlockIds(
  node: HierarchyNode
): IterableIterator<string> {
  if (node.kind === "block") {
    yield node.id;
  }
  yield* blockIdsUnder(node);
}

export function findHierarchyNode(
  nodes: readonly HierarchyNode[],
  id: string
): HierarchyNode | null {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }

    const found = findHierarchyNode(
      node.children,
      id
    );
    if (found !== null) {
      return found;
    }
  }

  return null;
}
