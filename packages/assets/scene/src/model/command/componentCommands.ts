// Import Third-party Dependencies
import {
  insertedBefore,
  withBefore
} from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import { ComponentChange } from "../changes/ComponentChange.ts";
import { ownedCopy } from "../ownedCopy.ts";
import {
  fitsDataLimit,
  isPlainId
} from "../sceneLimits.ts";
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import { nodeComponents } from "../tree/sceneNodes.ts";
import { SceneBefore } from "./SceneBefore.ts";
import {
  existing,
  noWrites,
  type SceneCommandSpecs
} from "./SceneCommandSpec.ts";
import { SceneCommandTarget } from "./SceneCommandTarget.ts";
import {
  componentRefs,
  SceneValueRef
} from "./SceneValueRef.ts";

type ComponentAction =
  | "component-added"
  | "component-removed"
  | "component-moved"
  | "component-changed"
  | "component-assets-changed"
  | "component-bindings-changed";

export const COMPONENT_COMMANDS: SceneCommandSpecs<ComponentAction> = {
  "component-added": {
    slot: (tree, { actorId, component, beforeId }) => isComponentSlot(tree, beforeId, actorId, component.id),
    accepts: (tree, { actorId, component }) => tree.canHoldComponents(actorId) &&
      tree.componentOwner(component.id) === undefined &&
      isPlainId(component.id) &&
      fitsDataLimit(component.data),
    apply: (store, { actorId, component, beforeId }) => store.addComponent(actorId, component, beforeId),
    before: (tree, { actorId }) => SceneBefore.owner(tree, actorId),
    writes: noWrites,
    conflicts: ({ actorId }) => [SceneValueRef.actorComponents(actorId)],
    created: ({ component }) => componentRefs(component),
    target: (_tree, { actorId, component }) => SceneCommandTarget.component(actorId, component.id),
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
    before: (tree, { actorId }) => SceneBefore.owner(tree, actorId),
    writes: noWrites,
    conflicts: ({ actorId, id }, { nodes }) => [
      SceneValueRef.actorComponents(actorId),
      ...nodes
        .flatMap(nodeComponents)
        .filter((component) => component.id === id)
        .flatMap(componentRefs)
    ],
    target: (_tree, { actorId, id }) => SceneCommandTarget.component(actorId, id),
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
    apply: (store, { actorId, id, beforeId }) => store.updateComponents(actorId, (components) => {
      const moved = components.find((component) => component.id === id);

      return moved === undefined ? components : insertedBefore(
        components.filter((component) => component.id !== id),
        moved,
        beforeId
      );
    }),
    before: (tree, { actorId }) => SceneBefore.owner(tree, actorId),
    writes: noWrites,
    conflicts: ({ actorId }) => [SceneValueRef.actorComponents(actorId)],
    target: (_tree, { actorId, id }) => SceneCommandTarget.component(actorId, id),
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
    before: (tree, { id }) => SceneBefore.component(tree, id),
    writes: (command) => new ComponentChange(command).fields().map(
      (field) => SceneValueRef.componentField(command.id, field)
    ),
    target: (tree, { id }) => SceneCommandTarget.ownedComponent(tree, id),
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
    before: (tree, { id }) => SceneBefore.component(tree, id),
    writes: ({ id, assets }) => Object.keys(assets).map(
      (slot) => SceneValueRef.componentAsset(id, slot)
    ),
    target: (tree, { id }) => SceneCommandTarget.ownedComponent(tree, id),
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
  "component-bindings-changed": {
    accepts: (tree, { id }) => tree.componentOwner(id) !== undefined,
    apply: (store, command) => store.updateComponent(command.id, (component) => {
      const { bindings, ...rest } = component;
      const bound = Object.entries({
        ...bindings,
        ...structuredClone(command.bindings)
      }).filter(([, binding]) => binding !== null);

      return bound.length === 0 ? rest : {
        ...rest,
        bindings: Object.fromEntries(bound)
      };
    }),
    before: (tree, { id }) => SceneBefore.component(tree, id),
    writes: ({ id, bindings }) => Object.keys(bindings).map(
      (name) => SceneValueRef.componentBinding(id, name)
    ),
    target: (tree, { id }) => SceneCommandTarget.ownedComponent(tree, id),
    invert: (tree, { id, bindings }) => {
      const component = existing(tree.component(id), "component", id);

      return [{
        action: "component-bindings-changed",
        id,
        bindings: Object.fromEntries(
          Object.keys(bindings).map((name) => [name, component.bindings?.[name] ?? null])
        )
      }];
    },
    label: () => "Change component binding"
  }
};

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
