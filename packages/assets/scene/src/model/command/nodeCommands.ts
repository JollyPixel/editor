// Import Third-party Dependencies
import { withBefore } from "@jolly-pixel/asset.common";
import {
  LayerMask,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { ownedCopy } from "../ownedCopy.ts";
import { SceneTransform } from "../SceneTransform.ts";
import { TemplateReference } from "../TemplateReference.ts";
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import {
  isSceneActor,
  isSceneFolder,
  isSceneTemplate
} from "../tree/sceneNodes.ts";
import type {
  SceneCommand,
  SceneNodeView
} from "../types.ts";
import { SceneBefore } from "./SceneBefore.ts";
import {
  existing,
  nodeLabel,
  noWrites,
  type SceneCommandSpecs
} from "./SceneCommandSpec.ts";
import { SceneCommandTarget } from "./SceneCommandTarget.ts";
import {
  removedRefs,
  SceneValueRef,
  transformRefs,
  wholeNodeRefs
} from "./SceneValueRef.ts";

type NodeAction =
  | "node-added"
  | "node-removed"
  | "node-moved"
  | "node-renamed"
  | "node-visibility"
  | "actor-layers-changed"
  | "actor-transformed"
  | "template-exported"
  | "node-render-changed"
  | "node-lock-changed";

export const NODE_COMMANDS: SceneCommandSpecs<NodeAction> = {
  "node-added": {
    slot: (tree, { nodes: [root], beforeId }) => root !== undefined &&
      tree.isSiblingSlot(beforeId, root.parentId, root.id),
    accepts: (tree, { nodes }) => tree.canAdd(nodes),
    apply: (store, { nodes, beforeId }) => store.insert(nodes, beforeId),
    before: (_tree, { nodes }) => new SceneBefore([], nodes.slice(0, 1).map(({ parentId }) => parentId)),
    writes: noWrites,
    conflicts: () => [],
    created: ({ nodes }) => nodes.flatMap(wholeNodeRefs),
    target: (_tree, { nodes: [root] }) => (root === undefined ? null : SceneCommandTarget.node(root.id)),
    invert: (_tree, { nodes: [root] }) => (root === undefined ?
      [] :
      [{ action: "node-removed", id: root.id }]),
    label: ({ nodes }) => nodeLabel(nodes[0], "Add actor", "Add folder")
  },
  "node-removed": {
    accepts: (tree, { id }) => tree.has(id),
    apply: (store, { id }) => store.remove(id),
    before: (tree, { id }) => SceneBefore.subtree(tree, id),
    writes: noWrites,
    conflicts: ({ id }, { nodes }) => removedRefs(id, nodes),
    guards: ({ id }, { nodes }) => [...removedRefs(id, nodes), SceneValueRef.subtree(id)],
    target: (_tree, { id }) => SceneCommandTarget.node(id),
    invert: (tree, { id }) => [{
      action: "node-added",
      nodes: ownedCopy(tree.subtree(id)),
      ...withBefore(tree.findNextSibling(id))
    }],
    label: (_command, { nodes }) => nodeLabel(nodes[0], "Remove actor", "Remove folder")
  },
  "node-moved": {
    slot: (tree, { id, parentId, beforeId }) => tree.isSiblingSlot(beforeId, parentId, id),
    accepts: canMove,
    apply: (store, command) => {
      const { id, parentId, beforeId, transform, anchor, transforms = [] } = command;
      store.move(id, parentId, beforeId);
      if (transform !== undefined) {
        store.updateActor(id, (actor) => {
          const { anchor: _anchor, ...unanchored } = actor;

          return {
            ...unanchored,
            transform: structuredClone(transform),
            ...anchor === undefined ? {} : { anchor: structuredClone(anchor) }
          };
        });
      }
      for (const child of transforms) {
        store.updateActor(child.id, (actor) => {
          return {
            ...actor,
            transform: structuredClone(child.transform)
          };
        });
      }
    },
    before: (tree, { id, parentId, transforms = [] }) => {
      const { nodes, containers } = SceneBefore.node(tree, id);

      return new SceneBefore(
        [...nodes, ...transforms.flatMap((child) => tree.actor(child.id) ?? [])],
        [...containers, parentId]
      );
    },
    writes: noWrites,
    conflicts: ({ id, transform, transforms = [] }) => [
      SceneValueRef.nodeParent(id),
      ...transform === undefined ? [] : transformRefs(id),
      ...transforms.flatMap((child) => transformRefs(child.id))
    ],
    target: (_tree, { id }) => SceneCommandTarget.node(id),
    invert: (tree, { id, transforms }) => {
      const node = existing(tree.node(id), "node", id);
      const placement = isSceneFolder(node) ? {} : {
        transform: node.transform,
        ...node.anchor === undefined ? {} : { anchor: node.anchor }
      };

      return [{
        action: "node-moved",
        id,
        parentId: node.parentId,
        ...placement,
        ...transforms === undefined ? {} : {
          transforms: transforms.map((child) => {
            return {
              id: child.id,
              transform: existing(tree.actor(child.id), "actor", child.id).transform
            };
          })
        },
        ...withBefore(tree.findNextSibling(id))
      }];
    },
    label: (_command, { nodes }) => nodeLabel(nodes[0], "Move actor", "Move folder")
  },
  "node-renamed": {
    accepts: (tree, { id }) => tree.has(id),
    apply: (store, { id, name }) => store.updateNode(id, (node) => {
      return {
        ...node,
        name
      };
    }),
    before: (tree, { id }) => SceneBefore.node(tree, id),
    writes: ({ id }) => [SceneValueRef.nodeName(id)],
    target: (_tree, { id }) => SceneCommandTarget.node(id),
    invert: (tree, { id }) => [{
      action: "node-renamed",
      id,
      name: existing(tree.node(id), "node", id).name
    }],
    label: (_command, { nodes }) => nodeLabel(nodes[0], "Rename actor", "Rename folder")
  },
  "node-visibility": {
    accepts: (tree, { id }) => tree.has(id),
    apply: (store, { id, visible }) => store.updateNode(id, (node) => {
      return {
        ...node,
        visible
      };
    }),
    before: (tree, { id }) => SceneBefore.node(tree, id),
    writes: ({ id }) => [SceneValueRef.nodeVisibility(id)],
    target: (_tree, { id }) => SceneCommandTarget.node(id),
    invert: (tree, { id }) => [{
      action: "node-visibility",
      id,
      visible: existing(tree.node(id), "node", id).visible
    }],
    label: (_command, { nodes }) => nodeLabel(
      nodes[0],
      "Change visibility",
      "Change folder visibility"
    )
  },
  "actor-layers-changed": {
    accepts: (tree, { id }) => tree.actor(id) !== undefined,
    apply: (store, { id, layers }) => store.updateActor(id, (actor) => {
      const { layers: _layers, ...rest } = actor;

      return {
        ...rest,
        ...Systems.captureSceneLayers(new LayerMask(layers))
      };
    }),
    before: (tree, { id }) => SceneBefore.node(tree, id),
    writes: ({ id }) => [SceneValueRef.actorLayers(id)],
    target: (_tree, { id }) => SceneCommandTarget.node(id),
    invert: (tree, { id }) => [{
      action: "actor-layers-changed",
      id,
      layers: Systems.readSceneLayers(existing(tree.actor(id), "actor", id)).bits
    }],
    label: () => "Change layers"
  },
  "actor-transformed": {
    accepts: (tree, { id }) => tree.canTransform(id),
    apply: (store, { id, transform }) => store.updateActor(id, (actor) => {
      return {
        ...actor,
        transform: SceneTransform.create(
          SceneTransform.patch(transform).applyTo(actor.transform)
        )
      };
    }),
    before: (tree, { id }) => SceneBefore.node(tree, id),
    writes: ({ id, transform }) => SceneTransform.patch(transform).fields().map(
      (field) => SceneValueRef.transform(id, field)
    ),
    target: (_tree, { id }) => SceneCommandTarget.node(id),
    invert: (tree, { id, transform }) => [{
      action: "actor-transformed",
      id,
      transform: SceneTransform.patch(transform).revert(existing(tree.actor(id), "actor", id).transform).set
    }],
    label: () => "Transform actor"
  },
  "template-exported": {
    accepts: (tree, { id }) => tree.template(id) !== undefined,
    apply: (store, { id, exported }) => store.updateNode(id, (node) => {
      if (!isSceneTemplate(node)) {
        return node;
      }

      const { exported: _exported, ...rest } = node;

      return exported ? {
        ...rest,
        exported
      } : rest;
    }),
    before: (tree, { id }) => SceneBefore.node(tree, id),
    writes: ({ id }) => [SceneValueRef.templateExported(id)],
    target: (_tree, { id }) => SceneCommandTarget.node(id),
    invert: (tree, { id }) => [{
      action: "template-exported",
      id,
      exported: existing(tree.template(id), "template", id).exported === true
    }],
    label: ({ exported }) => (exported ? "Share template" : "Stop sharing template")
  },
  "node-render-changed": {
    accepts: (tree, { id }) => tree.has(id),
    apply: (store, { id, render }) => store.updateNode(id, (node) => {
      const { render: _render, ...rest } = node;
      const hasHints = render.static !== undefined || render.batch !== undefined;

      return hasHints ?
        {
          ...rest,
          render: structuredClone(render)
        } :
        rest;
    }),
    before: (tree, { id }) => SceneBefore.node(tree, id),
    writes: ({ id }) => [SceneValueRef.nodeRender(id)],
    target: (_tree, { id }) => SceneCommandTarget.node(id),
    invert: (tree, { id }) => {
      const node = existing(tree.node(id), "node", id);

      return [{
        action: "node-render-changed",
        id,
        render: structuredClone(node.render ?? {})
      }];
    },
    label: () => "Change render hints"
  },
  "node-lock-changed": {
    accepts: (tree, { id }) => tree.has(id),
    apply: (store, { id, locked }) => store.updateNode(id, (node) => {
      const { locked: _locked, ...rest } = node;

      return locked ?
        {
          ...rest,
          locked
        } :
        rest;
    }),
    before: (tree, { id }) => SceneBefore.node(tree, id),
    writes: ({ id }) => [SceneValueRef.nodeLock(id)],
    target: (_tree, { id }) => SceneCommandTarget.node(id),
    invert: (tree, { id }) => [{
      action: "node-lock-changed",
      id,
      locked: tree.holdsLock(id)
    }],
    label: ({ locked }, { nodes }) => (locked ?
      nodeLabel(nodes[0], "Lock actor", "Lock folder") :
      nodeLabel(nodes[0], "Unlock actor", "Unlock folder"))
  }
};

function canMove(
  tree: SceneTreeReader,
  command: Extract<SceneCommand, { action: "node-moved"; }>
): boolean {
  const { id, parentId, beforeId, transform, anchor, transforms } = command;
  const node = tree.node(id);
  if (
    node === undefined ||
    !tree.canMove(id, parentId, beforeId) ||
    !keepsTemplate(tree, node, parentId)
  ) {
    return false;
  }
  if (isSceneFolder(node)) {
    const children = new Set(Array.from(tree.childActors(id), (actor) => actor.id));

    return transform === undefined &&
      anchor === undefined &&
      (transforms ?? []).every((child) => children.delete(child.id));
  }

  return transforms === undefined && transform !== undefined && (
    anchor === undefined || (
      parentId !== null &&
      tree.actor(parentId) !== undefined
    )
  );
}

function keepsTemplate(
  tree: SceneTreeReader,
  node: SceneNodeView,
  parentId: string | null
): boolean {
  if (isSceneTemplate(node)) {
    return parentId === null;
  }

  const templateId = tree.findTemplateId(parentId);
  if (tree.findTemplateId(node.parentId) !== templateId) {
    return false;
  }
  if (templateId === null) {
    return true;
  }

  const reference = new TemplateReference(templateId);

  return !tree.subtree(node.id).some(
    (entry) => isSceneActor(entry) && reference.matches(entry.template)
  );
}
