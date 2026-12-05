// Import Internal Dependencies
import type { SceneTreeReader } from "../tree/SceneTree.ts";

export class SceneCommandTarget {
  static node(
    nodeId: string
  ): SceneCommandTarget {
    return new SceneCommandTarget(nodeId, null);
  }

  static component(
    nodeId: string | null,
    componentId: string
  ): SceneCommandTarget {
    return new SceneCommandTarget(nodeId, componentId);
  }

  static ownedComponent(
    tree: SceneTreeReader,
    componentId: string
  ): SceneCommandTarget {
    return new SceneCommandTarget(tree.componentOwner(componentId) ?? null, componentId);
  }

  readonly nodeId: string | null;
  readonly componentId: string | null;

  constructor(
    nodeId: string | null,
    componentId: string | null
  ) {
    this.nodeId = nodeId;
    this.componentId = componentId;
  }
}
