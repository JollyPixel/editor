// Import Internal Dependencies
import { ownedCopy } from "../ownedCopy.ts";
import { SceneFootprint } from "../footprint/SceneFootprint.ts";
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import type {
  SceneCommand,
  SceneNodeView,
  SceneSnapshot
} from "../../network/types.ts";

export interface SceneImage {
  readonly before: SceneFootprint;
  readonly order: readonly string[];
}

export function captureSceneImage(
  tree: SceneTreeReader,
  command: SceneCommand
): SceneImage {
  return {
    before: SceneFootprint.capture(tree, command),
    order: [...tree.nodeIds()]
  };
}

export function restoreSceneImages(
  tree: SceneTreeReader,
  images: readonly SceneImage[]
): SceneSnapshot {
  const entries = new Map(
    Array.from(tree.nodes(), (node) => [node.id, node])
  );
  let environment = tree.environment;
  for (const { before } of [...images].reverse()) {
    for (const node of before.nodes) {
      entries.set(node.id, node);
    }
    if (before.environment !== undefined) {
      environment = before.environment;
    }
  }
  const order = images.at(0)?.order ?? [...entries.keys()];

  return ownedCopy({
    environment,
    nodes: inTreeOrder(order.flatMap((id) => entries.get(id) ?? []))
  });
}

function inTreeOrder(
  nodes: readonly SceneNodeView[]
): SceneNodeView[] {
  const byParent = Map.groupBy(nodes, (node) => node.parentId);
  const ordered: SceneNodeView[] = [];
  const pending = [...(byParent.get(null) ?? [])].reverse();
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    ordered.push(node);
    pending.push(...[...(byParent.get(node.id) ?? [])].reverse());
  }

  return ordered;
}
