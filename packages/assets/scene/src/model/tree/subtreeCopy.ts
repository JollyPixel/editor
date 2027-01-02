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

export interface PrunedCopy<TCopy> {
  readonly copy: TCopy;
  readonly lostLinks: number;
}

export class SceneIdRemap {
  static renewing(
    nodes: Iterable<SceneNodeView>
  ): SceneIdRemap {
    const remap = new SceneIdRemap();
    for (const node of nodes) {
      remap.renew(node.id, nodeComponents(node));
    }

    return remap;
  }

  static keeping(
    nodes: Iterable<SceneNodeView>
  ): SceneIdRemap {
    const remap = new SceneIdRemap();
    for (const node of nodes) {
      remap.#nodes.set(node.id, node.id);
      for (const { id } of nodeComponents(node)) {
        remap.#components.set(id, id);
      }
    }

    return remap;
  }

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
    return this.#node(node, (target) => this.#follow(target) ?? target);
  }

  component(
    component: SceneComponentView
  ): SceneComponentJSON {
    return this.#component(component, (target) => this.#follow(target) ?? target);
  }

  prunedNodes(
    nodes: readonly SceneNodeView[],
    outside: Systems.BindingResolver
  ): PrunedCopy<SceneNodeJSON[]> {
    return this.#pruned(
      outside,
      (resolve) => nodes.map((node) => this.#node(node, resolve))
    );
  }

  prunedComponent(
    component: SceneComponentView,
    outside: Systems.BindingResolver
  ): PrunedCopy<SceneComponentJSON> {
    return this.#pruned(
      outside,
      (resolve) => this.#component(component, resolve)
    );
  }

  #pruned<TCopy>(
    outside: Systems.BindingResolver,
    copyWith: (resolve: Systems.BindingResolver) => TCopy
  ): PrunedCopy<TCopy> {
    let lostLinks = 0;
    const copy = copyWith((target) => {
      const found = this.#follow(target) ?? outside(target);
      if (found === null) {
        lostLinks++;
      }

      return found;
    });

    return {
      copy,
      lostLinks
    };
  }

  #node(
    node: SceneNodeView,
    resolve: Systems.BindingResolver
  ): SceneNodeJSON {
    if (isSceneFolder(node)) {
      return {
        ...node,
        id: this.#nodeId(node.id),
        parentId: this.#parentId(node.parentId)
      };
    }

    const copy = ownedCopy<SceneActorJSON>(node);
    const components = copy.components.map((component) => this.#component(component, resolve));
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
        overrides: Systems.PrefabOverrides.from(copy.overrides).retarget(resolve).toFile()
      }
    };
  }

  #component(
    component: SceneComponentView,
    resolve: Systems.BindingResolver
  ): SceneComponentJSON {
    const copy = ownedCopy<SceneComponentJSON>(component);
    const { connections, bindings } = copy;

    return {
      ...copy,
      id: this.#componentId(copy.id),
      ...connections === undefined ? {} : {
        connections: connections.flatMap(
          (connection) => Systems.SceneConnection.from(connection).retarget(resolve)?.toFile() ?? []
        )
      },
      ...bindings === undefined ? {} : {
        bindings: Systems.mapKept(
          bindings,
          (binding) => resolve(Systems.BindingTarget.from(binding))?.toFile() ?? null
        )
      }
    };
  }

  #follow(
    target: Systems.BindingTarget
  ): Systems.BindingTarget | null {
    const ids = target.kind === "actor" ? this.#nodes : this.#components;
    const id = ids.get(target.id) ?? this.#findInstancePath(target.id);

    return id === undefined ? null : target.withId(id);
  }

  #nodeId(
    id: string
  ): string {
    return this.#nodes.get(id) ?? this.#findInstancePath(id) ?? id;
  }

  #parentId(
    id: string | null
  ): string | null {
    return id === null ? null : this.#nodeId(id);
  }

  #componentId(
    id: string
  ): string {
    return this.#components.get(id) ?? this.#findInstancePath(id) ?? id;
  }

  #findInstancePath(
    id: string
  ): string | undefined {
    let inner = InstancePath.parse(id);
    while (inner !== null) {
      const { ownerId } = inner;
      const instanceId = this.#nodes.get(ownerId);
      if (instanceId !== undefined) {
        return InstancePath.join(instanceId, id.slice(ownerId.length + 1));
      }
      inner = InstancePath.parse(ownerId);
    }

    return undefined;
  }
}

export function copySubtree(
  source: readonly SceneNodeView[],
  siblingNames: ReadonlySet<string>
): SceneNodeJSON[] {
  const remap = SceneIdRemap.renewing(source);

  return source.map((node, index) => {
    const copy = remap.node(node);

    return index === 0 ? {
      ...copy,
      name: freeName(node.name, siblingNames)
    } : copy;
  });
}

export function freeName(
  name: string,
  siblingNames: ReadonlySet<string>
): string {
  if (!siblingNames.has(name)) {
    return name;
  }

  const groups = kCopySuffix.exec(name)?.groups;
  const base = groups === undefined ? name : groups.base;
  let count = groups === undefined ? 1 : Number(groups.count) + 1;
  while (siblingNames.has(`${base} (${count})`)) {
    count++;
  }

  return `${base} (${count})`;
}
