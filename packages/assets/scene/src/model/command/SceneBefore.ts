// Import Internal Dependencies
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import type {
  SceneEnvironmentView,
  SceneNodeView
} from "../types.ts";

export class SceneBefore {
  static readonly NOTHING = new SceneBefore([], []);

  static node(
    tree: SceneTreeReader,
    id: string
  ): SceneBefore {
    const node = tree.node(id);

    return node === undefined ?
      SceneBefore.NOTHING :
      new SceneBefore([node], [node.parentId]);
  }

  static owner(
    tree: SceneTreeReader,
    actorId: string
  ): SceneBefore {
    const { nodes, containers } = SceneBefore.node(tree, actorId);

    return new SceneBefore(nodes, [...containers, actorId]);
  }

  static component(
    tree: SceneTreeReader,
    componentId: string
  ): SceneBefore {
    const ownerId = tree.componentOwner(componentId);

    return ownerId === undefined ?
      SceneBefore.NOTHING :
      SceneBefore.owner(tree, ownerId);
  }

  static subtree(
    tree: SceneTreeReader,
    id: string
  ): SceneBefore {
    const nodes = tree.subtree(id);

    return new SceneBefore(nodes, nodes.map(({ parentId }) => parentId));
  }

  static environment(
    tree: SceneTreeReader
  ): SceneBefore {
    return new SceneBefore([], [], tree.environment);
  }

  readonly nodes: readonly SceneNodeView[];
  readonly containers: readonly (string | null)[];
  readonly environment: SceneEnvironmentView | undefined;

  constructor(
    nodes: readonly SceneNodeView[],
    containers: readonly (string | null)[],
    environment?: SceneEnvironmentView
  ) {
    this.nodes = nodes;
    this.containers = containers;
    this.environment = environment;
  }
}
