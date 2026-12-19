// Import Third-party Dependencies
import { withBefore } from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import type { VoxelModelCommandAction } from "../types.ts";
import type { ModelTreeReader } from "../ModelTree.ts";
import type { ModelImages } from "./modelImages.ts";
import {
  entrySlot,
  existing,
  firstName,
  noWrites,
  nothingBefore,
  present,
  readded,
  type ModelCommandSpecs
} from "./ModelCommandSpec.ts";
import {
  nodeValueRefs,
  type ModelValueRef
} from "./ModelValueRef.ts";

type NodeAction = Extract<VoxelModelCommandAction, `node-${string}`>;

export const NODE_COMMANDS: ModelCommandSpecs<NodeAction> = {
  "node-added": {
    accepts: (tree, { node, beforeId }) => tree.nodes.canAdd(node, beforeId) &&
      tree.materials.isAssignable(node.kind === "block" ? node.materialId : undefined),
    apply: (stores, { node, beforeId }) => stores.nodes.add(node, beforeId),
    before: nothingBefore,
    slot: ({ node, beforeId }) => entrySlot("nodes", node, beforeId),
    node: ({ node }) => node.id,
    writes: noWrites,
    invert: (_tree, { node }) => [{ action: "node-removed", id: node.id }],
    label: ({ node }) => `Add ${node.name}`
  },
  "node-removed": {
    accepts: (tree, { id }) => tree.nodes.has(id),
    apply: (stores, { id }) => stores.nodes.remove(id),
    before: (tree, { id }) => {
      return { nodes: tree.nodes.subtreeFrom(id) };
    },
    removes: ({ id }) => {
      return { which: "nodes", id };
    },
    node: ({ id }) => id,
    writes: noWrites,
    conflicts: ({ id }) => nodeValueRefs(id),
    invert: (tree, { id }) => readded(tree.nodes, id, "node").map(({ entry, before }) => {
      return {
        action: "node-added",
        node: entry,
        ...before
      };
    }),
    label: (_command, before) => `Delete ${firstName(before.nodes)}`
  },
  "node-renamed": {
    accepts: (tree, { id }) => tree.nodes.has(id),
    apply: (stores, { id, name }) => stores.nodes.rename(id, name),
    before: nodeBefore,
    node: ({ id }) => id,
    writes: ({ id }) => [{ kind: "name", id }],
    invert: (tree, { id }) => {
      const node = existing(tree.nodes.get(id), "node", id);

      return [{ action: "node-renamed", id, name: node.name }];
    },
    label: (_command, before) => `Rename ${firstName(before.nodes)}`
  },
  "node-moved": {
    accepts: (tree, { id, parentId, beforeId, transforms }) => (
      tree.nodes.canMove(id, parentId, beforeId) &&
      transforms.every((transform) => tree.nodes.isBlock(transform.id))
    ),
    apply: (stores, { id, parentId, beforeId, transforms }) => {
      stores.nodes.move(id, parentId, beforeId);
      for (const { id: blockId, transform } of transforms) {
        stores.nodes.patchBlock(blockId, { transform });
      }
    },
    before: (tree, { id, transforms }) => {
      const ids = new Set([id, ...transforms.map((transform) => transform.id)]);

      return { nodes: [...ids].flatMap((each) => present(tree.nodes.get(each))) };
    },
    slot: ({ id, parentId, beforeId }) => {
      return {
        which: "nodes",
        id,
        parentId,
        beforeId
      };
    },
    node: ({ id }) => id,
    writes: noWrites,
    conflicts: ({ id, transforms }) => [
      { kind: "parent", id },
      ...transforms.map(({ id: blockId }): ModelValueRef => {
        return { kind: "transform", id: blockId };
      })
    ],
    invert: (tree, { id, transforms }) => {
      const node = existing(tree.nodes.get(id), "node", id);

      return [{
        action: "node-moved",
        id,
        parentId: node.parentId,
        transforms: transforms.map(({ id: blockId }) => {
          return {
            id: blockId,
            transform: existing(tree.nodes.block(blockId), "node", blockId).transform
          };
        }),
        ...withBefore(tree.nodes.findNextSibling(id))
      }];
    },
    label: (_command, before) => `Move ${firstName(before.nodes)}`
  },
  "node-transformed": {
    accepts: (tree, { id }) => tree.nodes.isBlock(id),
    apply: (stores, { id, transform, flipAxes, uv }) => stores.nodes.patchBlock(id, {
      transform,
      ...flipAxes === undefined ? {} : { flipAxes },
      ...uv === undefined ? {} : { uv }
    }),
    before: nodeBefore,
    node: ({ id }) => id,
    writes: ({ id, flipAxes, uv }) => [
      { kind: "transform", id },
      ...flipAxes === undefined ? [] : [{ kind: "flip" as const, id }],
      ...uv === undefined ? [] : [{ kind: "uv" as const, id }]
    ],
    invert: (tree, { id, flipAxes, uv }) => {
      const block = existing(tree.nodes.block(id), "node", id);

      return [{
        action: "node-transformed",
        id,
        transform: block.transform,
        ...flipAxes === undefined ? {} : { flipAxes: block.flipAxes },
        ...uv === undefined ? {} : { uv: block.uv }
      }];
    },
    label: (_command, before) => `Transform ${firstName(before.nodes)}`
  },
  "node-uv-changed": {
    accepts: (tree, { id }) => tree.nodes.isBlock(id),
    apply: (stores, { id, uv }) => stores.nodes.patchBlock(id, { uv }),
    before: nodeBefore,
    node: ({ id }) => id,
    writes: ({ id }) => [{ kind: "uv", id }],
    invert: (tree, { id }) => {
      const block = existing(tree.nodes.block(id), "node", id);

      return [{ action: "node-uv-changed", id, uv: block.uv }];
    },
    label: (_command, before) => `Edit UVs of ${firstName(before.nodes)}`
  },
  "node-shape-changed": {
    accepts: (tree, { id }) => tree.nodes.isBlock(id),
    apply: (stores, { id, shape, uv }) => stores.nodes.patchBlock(id, { shape, uv }),
    before: nodeBefore,
    node: ({ id }) => id,
    writes: ({ id }) => [{ kind: "shape", id }, { kind: "uv", id }],
    invert: (tree, { id }) => {
      const block = existing(tree.nodes.block(id), "node", id);

      return [{ action: "node-shape-changed", id, shape: block.shape, uv: block.uv }];
    },
    label: (_command, before) => `Set shape of ${firstName(before.nodes)}`
  },
  "node-material-changed": {
    accepts: (tree, { id, materialId }) => tree.nodes.isBlock(id) &&
      tree.materials.isAssignable(materialId),
    apply: (stores, { id, materialId }) => stores.nodes.assignMaterial(id, materialId),
    before: nodeBefore,
    node: ({ id }) => id,
    writes: ({ id }) => [{ kind: "material", id }],
    invert: (tree, { id }) => [{
      action: "node-material-changed",
      id,
      materialId: tree.nodes.blockMaterialId(id) ?? null
    }],
    label: (_command, before) => `Set material of ${firstName(before.nodes)}`
  },
  "node-lock-changed": {
    accepts: (tree, { id }) => tree.nodes.has(id),
    apply: (stores, { id, locked }) => stores.nodes.lock(id, locked),
    before: nodeBefore,
    node: ({ id }) => id,
    writes: ({ id }) => [{ kind: "lock", id }],
    invert: (tree, { id }) => [{
      action: "node-lock-changed",
      id,
      locked: tree.nodes.holdsLock(id)
    }],
    label: ({ locked }, before) => `${locked ? "Lock" : "Unlock"} ${firstName(before.nodes)}`
  }
};

function nodeBefore(
  tree: ModelTreeReader,
  command: { id: string; }
): Partial<ModelImages> {
  return { nodes: present(tree.nodes.get(command.id)) };
}
