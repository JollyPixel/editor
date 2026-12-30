// Import Third-party Dependencies
import {
  isSceneActor,
  isSceneInstance,
  type SceneActorView,
  type SceneNodeView,
  type SceneTreeReader
} from "@jolly-pixel/asset.scene/client";

// Import Internal Dependencies
import type { SceneLiveView } from "../editing/SceneEditing.ts";

export type ExpandedNode =
  | { node: SceneNodeView; instance: null; }
  | { node: SceneActorView; instance: SceneActorView; };

export function* expandedNodes(
  tree: Pick<SceneTreeReader, "scopedNodes">,
  live: Pick<SceneLiveView, "expandedActors">,
  scope: string | null
): IterableIterator<ExpandedNode> {
  for (const node of tree.scopedNodes(scope)) {
    yield {
      node,
      instance: null
    };
    if (!isSceneActor(node) || !isSceneInstance(node)) {
      continue;
    }

    for (const inner of live.expandedActors(node.id)) {
      yield {
        node: inner,
        instance: node
      };
    }
  }
}

export function withInstanceComponents(
  actor: SceneActorView,
  live: Pick<SceneLiveView, "instanceComponents">
): SceneActorView {
  return actor.template === undefined ? actor : {
    ...actor,
    components: [...live.instanceComponents(actor.id), ...actor.components]
  };
}
