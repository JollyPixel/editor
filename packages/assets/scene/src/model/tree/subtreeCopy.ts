// Import Third-party Dependencies
import { randomId } from "@jolly-pixel/asset.common";
import {
  InstancePath,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type {
  SceneActorJSON,
  SceneComponentJSON,
  SceneComponentView,
  SceneNodeJSON,
  SceneNodeView
} from "../types.ts";
import { ownedCopy } from "../ownedCopy.ts";
import {
  isSceneFolder,
  isSceneTemplate,
  nodeComponents
} from "./sceneNodes.ts";

// CONSTANTS
const kCopySuffix = /^(?<base>.*) \((?<count>\d+)\)$/;

export class SceneIdRemap {
  #nodes = new Map<string, string>();
  #components = new Map<string, string>();

  renew(
    id: string,
    components: Iterable<{ readonly id: string; }> = []
  ): this {
    this.#nodes.set(id, randomId());
    for (const component of components) {
      this.renewComponent(component.id);
    }

    return this;
  }

  renewComponent(
    id: string
  ): this {
    this.#components.set(id, randomId());

    return this;
  }

  node(
    node: SceneNodeView
  ): SceneNodeJSON {
    if (isSceneFolder(node)) {
      return {
        ...node,
        id: this.#nodeId(node.id),
        parentId: this.#parentId(node.parentId)
      };
    }

    const copy = ownedCopy<SceneActorJSON>(node);
    const components = copy.components.map((component) => this.component(component));
    if (isSceneTemplate(copy)) {
      return {
        ...copy,
        id: this.#nodeId(copy.id),
        components
      };
    }

    return {
      ...copy,
      id: this.#nodeId(copy.id),
      parentId: this.#parentId(copy.parentId),
      components,
      ...copy.anchor === undefined ? {} : {
        anchor: {
          ...copy.anchor,
          component: this.#componentId(copy.anchor.component)
        }
      },
      ...copy.overrides?.components === undefined ? {} : {
        overrides: {
          ...copy.overrides,
          components: Object.fromEntries(
            Object.entries(copy.overrides.components).map(([path, entry]) => [
              path,
              {
                ...entry,
                ...this.#bindings(entry.bindings)
              }
            ])
          )
        }
      }
    };
  }

  component(
    component: SceneComponentView
  ): SceneComponentJSON {
    const copy = ownedCopy<SceneComponentJSON>(component);
    const { connections } = copy;

    return {
      ...copy,
      id: this.#componentId(copy.id),
      ...connections === undefined ? {} : {
        connections: connections.map((connection) => {
          return {
            ...connection,
            target: this.#componentId(connection.target)
          };
        })
      },
      ...this.#bindings(copy.bindings)
    };
  }

  #bindings(
    bindings: SceneComponentJSON["bindings"]
  ): Pick<SceneComponentJSON, "bindings"> {
    return bindings === undefined ? {} : {
      bindings: Object.fromEntries(
        Object.entries(bindings).map(([name, binding]) => [
          name,
          binding === null ? null : Systems.BindingTarget.from(binding).within({
            actor: (id) => this.#nodeId(id),
            component: (id) => this.#componentId(id)
          }).toFile()
        ])
      )
    };
  }

  #nodeId(
    id: string
  ): string {
    return this.#nodes.get(id) ?? this.#instancePathId(id);
  }

  #parentId(
    id: string | null
  ): string | null {
    return id === null ? null : this.#nodeId(id);
  }

  #componentId(
    id: string
  ): string {
    return this.#components.get(id) ?? this.#instancePathId(id);
  }

  #instancePathId(
    id: string
  ): string {
    let inner = InstancePath.parse(id);
    while (inner !== null) {
      const { ownerId } = inner;
      const instanceId = this.#nodes.get(ownerId);
      if (instanceId !== undefined) {
        return InstancePath.join(instanceId, id.slice(ownerId.length + 1));
      }
      inner = InstancePath.parse(ownerId);
    }

    return id;
  }
}

export function copySubtree(
  source: readonly SceneNodeView[],
  siblingNames: ReadonlySet<string>
): SceneNodeJSON[] {
  const remap = new SceneIdRemap();
  for (const node of source) {
    remap.renew(node.id, nodeComponents(node));
  }

  return source.map((node, index) => {
    const copy = remap.node(node);

    return index === 0 ? {
      ...copy,
      name: copyName(node.name, siblingNames)
    } : copy;
  });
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
