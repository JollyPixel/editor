// Import Third-party Dependencies
import {
  InvalidEntryError,
  withBefore
} from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import { ComponentChange } from "../changes/ComponentChange.ts";
import { OverrideChange } from "../changes/OverrideChange.ts";
import { ownedCopy } from "../ownedCopy.ts";
import { SceneTransform } from "../changes/SceneTransform.ts";
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import { isSceneFolder } from "../tree/sceneNodes.ts";
import type { SceneCommand } from "../../network/types.ts";

export function invert(
  tree: SceneTreeReader,
  command: SceneCommand
): SceneCommand[] {
  switch (command.action) {
    case "node-added": {
      const [root] = command.nodes;

      return root === undefined ? [] : [{ action: "node-removed", id: root.id }];
    }

    case "node-removed":
      return [{
        action: "node-added",
        nodes: ownedCopy(tree.subtree(command.id)),
        ...withBefore(tree.findNextSibling(command.id))
      }];

    case "node-moved": {
      const node = existing(tree.node(command.id), "node", command.id);
      const placement = isSceneFolder(node) ? {} : {
        transform: node.transform,
        ...node.anchor === undefined ? {} : { anchor: node.anchor }
      };

      return [{
        action: "node-moved",
        id: node.id,
        parentId: node.parentId,
        ...placement,
        ...withBefore(tree.findNextSibling(node.id))
      }];
    }

    case "node-renamed": {
      const node = existing(tree.node(command.id), "node", command.id);

      return [{ action: "node-renamed", id: node.id, name: node.name }];
    }

    case "node-visibility": {
      const node = existing(tree.node(command.id), "node", command.id);

      return [{ action: "node-visibility", id: node.id, visible: node.visible }];
    }

    case "actor-transformed": {
      const { transform } = existing(tree.actor(command.id), "actor", command.id);

      return [{
        action: "actor-transformed",
        id: command.id,
        transform: SceneTransform.patch(command.transform).revert(transform)
      }];
    }

    case "component-added":
      return [{
        action: "component-removed",
        actorId: command.actorId,
        id: command.component.id
      }];

    case "component-removed":
      return [{
        action: "component-added",
        actorId: command.actorId,
        component: ownedCopy(existing(tree.component(command.id), "component", command.id)),
        ...withBefore(tree.findNextComponent(command.id))
      }];

    case "component-moved":
      return [{
        action: "component-moved",
        actorId: command.actorId,
        id: command.id,
        ...withBefore(tree.findNextComponent(command.id))
      }];

    case "component-changed": {
      const { data } = existing(tree.component(command.id), "component", command.id);

      return [new ComponentChange(command).revert(data).toCommand(command.id)];
    }

    case "component-assets-changed": {
      const { assets } = existing(tree.component(command.id), "component", command.id);

      return [{
        action: "component-assets-changed",
        id: command.id,
        assets: Object.fromEntries(
          Object.keys(command.assets).map((slot) => [slot, assets[slot] ?? null])
        )
      }];
    }

    case "connection-added":
      return [{
        action: "connection-removed",
        componentId: command.componentId,
        id: command.connection.id
      }];

    case "connection-removed":
      return [{
        action: "connection-added",
        componentId: command.componentId,
        connection: ownedCopy(existing(
          tree.connection(command.componentId, command.id),
          "connection",
          command.id
        )),
        ...withBefore(tree.findNextConnection(command.componentId, command.id))
      }];

    case "actor-overridden":
    case "component-overridden": {
      const { overrides } = existing(tree.actor(command.id), "actor", command.id);

      return [OverrideChange.from(command).revert(overrides).toCommand()];
    }

    case "environment-changed":
      return [{
        action: "environment-changed",
        environment: tree.environment
      }];
  }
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
