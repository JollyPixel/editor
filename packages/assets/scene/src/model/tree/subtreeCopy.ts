// Import Third-party Dependencies
import { randomId } from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import type {
  SceneActorJSON,
  SceneComponentJSON,
  SceneNodeJSON,
  SceneNodeView
} from "../../network/types.ts";
import { ownedCopy } from "../ownedCopy.ts";
import {
  isSceneFolder,
  nodeComponents
} from "./sceneNodes.ts";

// CONSTANTS
const kCopySuffix = /^(?<base>.*) \((?<count>\d+)\)$/;

export function copySubtree(
  source: readonly SceneNodeView[],
  siblingNames: ReadonlySet<string>
): SceneNodeJSON[] {
  const ids = new Map<string, string>();
  const componentIds = new Map<string, string>();
  for (const node of source) {
    ids.set(node.id, randomId());
    for (const component of nodeComponents(node)) {
      componentIds.set(component.id, randomId());
    }
  }

  return source.map((node, index) => {
    const placed = {
      id: ids.get(node.id)!,
      name: index === 0 ? copyName(node.name, siblingNames) : node.name,
      parentId: node.parentId === null ?
        null :
        ids.get(node.parentId) ?? node.parentId
    };
    if (isSceneFolder(node)) {
      return {
        ...node,
        ...placed
      };
    }

    const copy = ownedCopy<SceneActorJSON>(node);

    return {
      ...copy,
      ...placed,
      components: copy.components.map(
        (component) => copyComponent(component, componentIds)
      ),
      ...copy.anchor === undefined ? {} : {
        anchor: {
          ...copy.anchor,
          component: componentIds.get(copy.anchor.component) ?? copy.anchor.component
        }
      }
    };
  });
}

function copyComponent(
  component: SceneComponentJSON,
  componentIds: ReadonlyMap<string, string>
): SceneComponentJSON {
  const { connections } = component;

  return {
    ...component,
    id: componentIds.get(component.id)!,
    ...connections === undefined ? {} : {
      connections: connections.map((connection) => {
        return {
          ...connection,
          target: componentIds.get(connection.target) ?? connection.target
        };
      })
    }
  };
}

function copyName(
  name: string,
  siblingNames: ReadonlySet<string>
): string {
  const groups = kCopySuffix.exec(name)?.groups;
  const base = groups === undefined ? name : groups.base;
  let count = groups === undefined ? 1 : Number(groups.count) + 1;
  while (siblingNames.has(`${base} (${count})`)) {
    count++;
  }

  return `${base} (${count})`;
}
