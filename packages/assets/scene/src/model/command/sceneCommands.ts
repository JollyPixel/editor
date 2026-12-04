// Import Third-party Dependencies
import {
  insertedBefore,
  InvalidEntryError,
  withBefore
} from "@jolly-pixel/asset.common";
import { InstancePath } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { ComponentChange } from "../changes/ComponentChange.ts";
import {
  OverrideChange,
  type OverrideCommand
} from "../changes/OverrideChange.ts";
import { ownedCopy } from "../ownedCopy.ts";
import { SceneTransform } from "../SceneTransform.ts";
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import {
  fitsDataLimit,
  isPlainId
} from "../tree/nodeListProblems.ts";
import {
  isPrefabInstance,
  isSceneFolder,
  nodeComponents
} from "../tree/sceneNodes.ts";
import type {
  SceneActorView,
  SceneCommand,
  SceneCommandAction,
  SceneComponentJSON,
  SceneComponentView,
  SceneEnvironmentView,
  SceneNodeView
} from "../types.ts";
import {
  componentRefs,
  removedRefs,
  SceneValueRef,
  transformRefs,
  wholeNodeRefs
} from "./SceneValueRef.ts";

export interface SceneStore {
  insert(nodes: readonly SceneNodeView[], beforeId: string | undefined): void;
  remove(id: string): void;
  move(
    id: string,
    parentId: string | null,
    beforeId: string | undefined
  ): void;
  updateNode(id: string, change: (node: SceneNodeView) => SceneNodeView): void;
  updateActor(id: string, change: (actor: SceneActorView) => SceneActorView): void;
  updateComponent(id: string, change: (component: SceneComponentView) => SceneComponentView): void;
  addComponent(
    actorId: string,
    component: SceneComponentJSON,
    beforeId: string | undefined
  ): void;
  removeComponent(actorId: string, id: string): void;
  changeEnvironment(environment: SceneEnvironmentView): void;
}

export interface SceneBefore {
  readonly nodes: readonly SceneNodeView[];
  readonly containers: readonly (string | null)[];
  readonly environment?: SceneEnvironmentView;
}

export interface SceneCommandTarget {
  readonly nodeId: string | null;
  readonly componentId: string | null;
}

interface SceneCommandSpec<TCommand extends SceneCommand> {
  slot?(tree: SceneTreeReader, command: TCommand): boolean;
  accepts(tree: SceneTreeReader, command: TCommand): boolean;
  apply(store: SceneStore, command: TCommand): void;
  before(tree: SceneTreeReader, command: TCommand): SceneBefore;
  writes(command: TCommand): SceneValueRef[] | null;
  conflicts?(command: TCommand, before: SceneBefore): SceneValueRef[];
  guards?(command: TCommand, before: SceneBefore): SceneValueRef[];
  created?(command: TCommand): SceneValueRef[];
  target(tree: SceneTreeReader, command: TCommand): SceneCommandTarget | null;
  invert(tree: SceneTreeReader, command: TCommand): SceneCommand[];
  label(command: TCommand, before: SceneBefore): string;
}

type SceneCommandSpecs = {
  [TAction in SceneCommandAction]: SceneCommandSpec<
    Extract<SceneCommand, { action: TAction; }>
  >;
};

// CONSTANTS
const kNothingBefore: SceneBefore = {
  nodes: [],
  containers: []
};

const kSceneCommands: SceneCommandSpecs = {
  "node-added": {
    slot: (tree, { nodes: [root], beforeId }) => root !== undefined &&
      tree.isSiblingSlot(beforeId, root.parentId, root.id),
    accepts: (tree, { nodes }) => tree.canAdd(nodes),
    apply: (store, { nodes, beforeId }) => store.insert(nodes, beforeId),
    before: (_tree, { nodes }) => {
      return {
        nodes: [],
        containers: nodes.slice(0, 1).map(({ parentId }) => parentId)
      };
    },
    writes: noWrites,
    conflicts: () => [],
    created: ({ nodes }) => nodes.flatMap(wholeNodeRefs),
    target: (_tree, { nodes: [root] }) => (root === undefined ? null : nodeTarget(root.id)),
    invert: (_tree, { nodes: [root] }) => (root === undefined ?
      [] :
      [{ action: "node-removed", id: root.id }]),
    label: ({ nodes }) => nodeLabel(nodes[0], "Add actor", "Add folder")
  },
  "node-removed": {
    accepts: (tree, { id }) => tree.has(id),
    apply: (store, { id }) => store.remove(id),
    before: (tree, { id }) => {
      const nodes = tree.subtree(id);

      return {
        nodes,
        containers: nodes.map(({ parentId }) => parentId)
      };
    },
    writes: noWrites,
    conflicts: ({ id }, { nodes }) => removedRefs(id, nodes),
    guards: ({ id }, { nodes }) => [...removedRefs(id, nodes), SceneValueRef.subtree(id)],
    target: (_tree, { id }) => nodeTarget(id),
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
      const node = tree.node(id);

      return {
        nodes: [node, ...transforms.map((child) => tree.actor(child.id))]
          .filter((entry) => entry !== undefined),
        containers: [...present(node).map((entry) => entry.parentId), parentId]
      };
    },
    writes: noWrites,
    conflicts: ({ id, transform, transforms = [] }) => [
      SceneValueRef.nodeParent(id),
      ...transform === undefined ? [] : transformRefs(id),
      ...transforms.flatMap((child) => transformRefs(child.id))
    ],
    target: (_tree, { id }) => nodeTarget(id),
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
    before: nodeBefore,
    writes: ({ id }) => [SceneValueRef.nodeName(id)],
    target: (_tree, { id }) => nodeTarget(id),
    invert: (tree, { id }) => {
      const node = existing(tree.node(id), "node", id);

      return [{ action: "node-renamed", id, name: node.name }];
    },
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
    before: nodeBefore,
    writes: ({ id }) => [SceneValueRef.nodeVisibility(id)],
    target: (_tree, { id }) => nodeTarget(id),
    invert: (tree, { id }) => {
      const node = existing(tree.node(id), "node", id);

      return [{ action: "node-visibility", id, visible: node.visible }];
    },
    label: (_command, { nodes }) => nodeLabel(
      nodes[0],
      "Change visibility",
      "Change folder visibility"
    )
  },
  "actor-transformed": {
    accepts: (tree, { id }) => tree.actor(id) !== undefined,
    apply: (store, { id, transform }) => store.updateActor(id, (actor) => {
      return {
        ...actor,
        transform: SceneTransform.create(
          SceneTransform.patch(transform).applyTo(actor.transform)
        )
      };
    }),
    before: nodeBefore,
    writes: ({ id, transform }) => SceneTransform.patch(transform).fields().map(
      (field) => SceneValueRef.transform(id, field)
    ),
    target: (_tree, { id }) => nodeTarget(id),
    invert: (tree, { id, transform }) => {
      const actor = existing(tree.actor(id), "actor", id);

      return [{
        action: "actor-transformed",
        id,
        transform: SceneTransform.patch(transform).revert(actor.transform).set
      }];
    },
    label: () => "Transform actor"
  },
  "component-added": {
    slot: (tree, { actorId, component, beforeId }) => isComponentSlot(tree, beforeId, actorId, component.id),
    accepts: (tree, { actorId, component }) => tree.canHoldComponents(actorId) &&
      tree.componentOwner(component.id) === undefined &&
      isPlainId(component.id) &&
      fitsDataLimit(component.data),
    apply: (store, { actorId, component, beforeId }) => store.addComponent(actorId, component, beforeId),
    before: (tree, { actorId }) => ownerBefore(tree, actorId),
    writes: noWrites,
    conflicts: ({ actorId }) => [SceneValueRef.actorComponents(actorId)],
    created: ({ component }) => componentRefs(component),
    target: (_tree, { actorId, component }) => componentTarget(actorId, component.id),
    invert: (_tree, { actorId, component }) => [{
      action: "component-removed",
      actorId,
      id: component.id
    }],
    label: () => "Add component"
  },
  "component-removed": {
    accepts: (tree, { actorId, id }) => tree.componentOwner(id) === actorId,
    apply: (store, { actorId, id }) => store.removeComponent(actorId, id),
    before: (tree, { actorId }) => ownerBefore(tree, actorId),
    writes: noWrites,
    conflicts: ({ actorId, id }, { nodes }) => [
      SceneValueRef.actorComponents(actorId),
      ...nodes
        .flatMap(nodeComponents)
        .filter((component) => component.id === id)
        .flatMap(componentRefs)
    ],
    target: (_tree, { actorId, id }) => componentTarget(actorId, id),
    invert: (tree, { actorId, id }) => [{
      action: "component-added",
      actorId,
      component: ownedCopy(existing(tree.component(id), "component", id)),
      ...withBefore(tree.findNextComponent(id))
    }],
    label: () => "Remove component"
  },
  "component-moved": {
    slot: (tree, { actorId, id, beforeId }) => isComponentSlot(tree, beforeId, actorId, id),
    accepts: (tree, { actorId, id }) => tree.componentOwner(id) === actorId,
    apply: (store, { actorId, id, beforeId }) => store.updateActor(actorId, (actor) => {
      const moved = actor.components.find((component) => component.id === id);

      return moved === undefined ? actor : {
        ...actor,
        components: insertedBefore(
          actor.components.filter((component) => component.id !== id),
          moved,
          beforeId
        )
      };
    }),
    before: (tree, { actorId }) => ownerBefore(tree, actorId),
    writes: noWrites,
    conflicts: ({ actorId }) => [SceneValueRef.actorComponents(actorId)],
    target: (_tree, { actorId, id }) => componentTarget(actorId, id),
    invert: (tree, { actorId, id }) => [{
      action: "component-moved",
      actorId,
      id,
      ...withBefore(tree.findNextComponent(id))
    }],
    label: () => "Reorder components"
  },
  "component-changed": {
    accepts: (tree, command) => {
      const component = tree.component(command.id);
      const change = ComponentChange.parse(command);

      return component !== undefined &&
        change !== null &&
        fitsDataLimit(change.applyTo(component.data));
    },
    apply: (store, command) => store.updateComponent(command.id, (component) => {
      return {
        ...component,
        data: new ComponentChange(command).applyTo(component.data)
      };
    }),
    before: (tree, { id }) => componentBefore(tree, id),
    writes: (command) => new ComponentChange(command).fields().map(
      (field) => SceneValueRef.componentField(command.id, field)
    ),
    target: (tree, { id }) => componentTarget(tree.componentOwner(id) ?? null, id),
    invert: (tree, command) => {
      const { data } = existing(tree.component(command.id), "component", command.id);

      return [new ComponentChange(command).revert(data).toCommand(command.id)];
    },
    label: () => "Edit component"
  },
  "component-assets-changed": {
    accepts: (tree, { id }) => tree.componentOwner(id) !== undefined,
    apply: (store, { id, assets }) => store.updateComponent(id, (component) => {
      return {
        ...component,
        assets: {
          ...component.assets,
          ...structuredClone(assets)
        }
      };
    }),
    before: (tree, { id }) => componentBefore(tree, id),
    writes: ({ id, assets }) => Object.keys(assets).map(
      (slot) => SceneValueRef.componentAsset(id, slot)
    ),
    target: (tree, { id }) => componentTarget(tree.componentOwner(id) ?? null, id),
    invert: (tree, { id, assets }) => {
      const component = existing(tree.component(id), "component", id);

      return [{
        action: "component-assets-changed",
        id,
        assets: Object.fromEntries(
          Object.keys(assets).map((slot) => [slot, component.assets[slot] ?? null])
        )
      }];
    },
    label: () => "Change component asset"
  },
  "connection-added": {
    slot: (tree, { componentId, connection, beforeId }) => beforeId === undefined || (
      beforeId !== connection.id &&
      tree.connection(componentId, beforeId) !== undefined
    ),
    accepts: (tree, { componentId, connection }) => tree.componentOwner(componentId) !== undefined &&
      isPlainId(connection.id) &&
      tree.connection(componentId, connection.id) === undefined,
    apply: (store, { componentId, connection, beforeId }) => store.updateComponent(
      componentId,
      (component) => {
        return {
          ...component,
          connections: insertedBefore(
            component.connections ?? [],
            structuredClone(connection),
            beforeId
          )
        };
      }
    ),
    before: (tree, { componentId }) => componentBefore(tree, componentId),
    writes: ({ componentId, connection }) => [SceneValueRef.connection(componentId, connection.id)],
    target: (tree, { componentId }) => componentTarget(tree.componentOwner(componentId) ?? null, componentId),
    invert: (_tree, { componentId, connection }) => [{
      action: "connection-removed",
      componentId,
      id: connection.id
    }],
    label: () => "Connect signal"
  },
  "connection-removed": {
    accepts: (tree, { componentId, id }) => tree.connection(componentId, id) !== undefined,
    apply: (store, { componentId, id }) => store.updateComponent(componentId, (component) => {
      const { connections = [], ...rest } = component;
      const kept = connections.filter((connection) => connection.id !== id);

      return kept.length === 0 ? rest : {
        ...rest,
        connections: kept
      };
    }),
    before: (tree, { componentId }) => componentBefore(tree, componentId),
    writes: ({ componentId, id }) => [SceneValueRef.connection(componentId, id)],
    target: (tree, { componentId }) => componentTarget(tree.componentOwner(componentId) ?? null, componentId),
    invert: (tree, { componentId, id }) => [{
      action: "connection-added",
      componentId,
      connection: ownedCopy(existing(tree.connection(componentId, id), "connection", id)),
      ...withBefore(tree.findNextConnection(componentId, id))
    }],
    label: () => "Disconnect signal"
  },
  "actor-overridden": {
    accepts: canOverride,
    apply: applyOverride,
    before: nodeBefore,
    writes: overrideWrites,
    target: (_tree, { id, path }) => nodeTarget(InstancePath.join(id, path)),
    invert: invertOverride,
    label: () => "Override actor"
  },
  "component-overridden": {
    accepts: canOverride,
    apply: applyOverride,
    before: nodeBefore,
    writes: overrideWrites,
    target: (_tree, { id, path }) => componentTarget(id, InstancePath.join(id, path)),
    invert: invertOverride,
    label: () => "Override component"
  },
  "environment-changed": {
    accepts: () => true,
    apply: (store, { environment }) => store.changeEnvironment(environment),
    before: (tree) => {
      return {
        ...kNothingBefore,
        environment: tree.environment
      };
    },
    writes: () => [SceneValueRef.environment()],
    target: () => null,
    invert: (tree) => [{
      action: "environment-changed",
      environment: tree.environment
    }],
    label: () => "Edit environment"
  }
};

export function acceptsSceneCommand(
  tree: SceneTreeReader,
  command: SceneCommand
): boolean {
  const spec = commandSpec(command);

  return (spec.slot?.(tree, command) ?? true) && spec.accepts(tree, command);
}

export function placeSceneCommand(
  tree: SceneTreeReader,
  command: SceneCommand
): SceneCommand {
  if (!("beforeId" in command) || (commandSpec(command).slot?.(tree, command) ?? true)) {
    return command;
  }

  const { beforeId: _beforeId, ...placed } = command;

  return placed;
}

export function applySceneCommand(
  store: SceneStore,
  command: SceneCommand
): void {
  commandSpec(command).apply(store, command);
}

export function invertSceneCommand(
  tree: SceneTreeReader,
  command: SceneCommand
): SceneCommand[] {
  return commandSpec(command).invert(tree, command);
}

export function sceneCommandBefore(
  tree: SceneTreeReader,
  command: SceneCommand
): SceneBefore {
  return commandSpec(command).before(tree, command);
}

export function sceneCommandTarget(
  tree: SceneTreeReader,
  command: SceneCommand
): SceneCommandTarget | null {
  return commandSpec(command).target(tree, command);
}

export function sceneCommandLabel(
  command: SceneCommand,
  before: SceneBefore
): string {
  return commandSpec(command).label(command, before);
}

export function sceneWriteRefs(
  command: SceneCommand
): SceneValueRef[] | null {
  return commandSpec(command).writes(command);
}

export function sceneWriteKeys(
  command: SceneCommand
): string[] | null {
  return sceneWriteRefs(command)?.map((ref) => ref.key) ?? null;
}

export function sceneConflictRefs(
  command: SceneCommand,
  before: SceneBefore
): SceneValueRef[] {
  const spec = commandSpec(command);

  return spec.conflicts?.(command, before) ?? spec.writes(command) ?? [];
}

export function sceneGuardRefs(
  command: SceneCommand,
  before: SceneBefore
): SceneValueRef[] {
  return commandSpec(command).guards?.(command, before) ?? sceneConflictRefs(command, before);
}

export function sceneCreatedRefs(
  command: SceneCommand
): SceneValueRef[] {
  return commandSpec(command).created?.(command) ?? [];
}

function commandSpec(
  command: SceneCommand
): SceneCommandSpec<SceneCommand> {
  return kSceneCommands[command.action];
}

function canMove(
  tree: SceneTreeReader,
  command: Extract<SceneCommand, { action: "node-moved"; }>
): boolean {
  const { id, parentId, beforeId, transform, anchor, transforms } = command;
  const node = tree.node(id);
  if (node === undefined || !tree.canMove(id, parentId, beforeId)) {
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

function canOverride(
  tree: SceneTreeReader,
  command: OverrideCommand
): boolean {
  const actor = tree.actor(command.id);
  const change = OverrideChange.from(command);

  return actor !== undefined &&
    isPrefabInstance(actor) &&
    !change.touchesNothing &&
    !change.contradicts &&
    fitsDataLimit(change.applyTo(actor.overrides) ?? {});
}

function applyOverride(
  store: SceneStore,
  command: OverrideCommand
): void {
  store.updateActor(command.id, (actor) => {
    const { overrides: _overrides, ...rest } = actor;
    const overrides = OverrideChange.from(command).applyTo(actor.overrides);

    return overrides === undefined ? rest : {
      ...rest,
      overrides
    };
  });
}

function overrideWrites(
  command: OverrideCommand
): SceneValueRef[] {
  const change = OverrideChange.from(command);

  return change.fields().map(
    (field) => SceneValueRef.override(command.id, change.group, command.path, field)
  );
}

function invertOverride(
  tree: SceneTreeReader,
  command: OverrideCommand
): SceneCommand[] {
  const { overrides } = existing(tree.actor(command.id), "actor", command.id);

  return [OverrideChange.from(command).revert(overrides).toCommand()];
}

function isComponentSlot(
  tree: SceneTreeReader,
  beforeId: string | undefined,
  actorId: string,
  id: string
): boolean {
  return beforeId === undefined || (
    beforeId !== id &&
    tree.componentOwner(beforeId) === actorId
  );
}

function nodeBefore(
  tree: SceneTreeReader,
  { id }: { id: string; }
): SceneBefore {
  const nodes = present(tree.node(id));

  return {
    nodes,
    containers: nodes.map(({ parentId }) => parentId)
  };
}

function ownerBefore(
  tree: SceneTreeReader,
  actorId: string
): SceneBefore {
  const nodes = present(tree.node(actorId));

  return {
    nodes,
    containers: [...nodes.map(({ parentId }) => parentId), actorId]
  };
}

function componentBefore(
  tree: SceneTreeReader,
  componentId: string
): SceneBefore {
  const ownerId = tree.componentOwner(componentId);

  return ownerId === undefined ? kNothingBefore : ownerBefore(tree, ownerId);
}

function nodeTarget(
  nodeId: string
): SceneCommandTarget {
  return {
    nodeId,
    componentId: null
  };
}

function componentTarget(
  nodeId: string | null,
  componentId: string
): SceneCommandTarget {
  return {
    nodeId,
    componentId
  };
}

function nodeLabel(
  node: SceneNodeView | undefined,
  actorLabel: string,
  folderLabel: string
): string {
  return node !== undefined && isSceneFolder(node) ? folderLabel : actorLabel;
}

function noWrites(): null {
  return null;
}

function present<T>(
  value: T | undefined
): T[] {
  return value === undefined ? [] : [value];
}

function existing<T>(
  value: T | undefined,
  entry: string,
  id: string
): T {
  if (value === undefined) {
    throw new InvalidEntryError(entry, id, "is missing for a command the tree accepted");
  }

  return value;
}
