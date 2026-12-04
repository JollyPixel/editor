// Import Internal Dependencies
import type {
  SceneActorView,
  SceneComponentView,
  SceneNodeView
} from "../../network/types.ts";

type FolderNode = { readonly kind: "folder"; };
type KindedNode = { readonly kind?: SceneNodeView["kind"]; };

export function isSceneFolder<TNode extends KindedNode>(
  node: TNode
): node is Extract<TNode, FolderNode> {
  return node.kind === "folder";
}

export function isSceneActor<TNode extends KindedNode>(
  node: TNode
): node is Exclude<TNode, FolderNode> {
  return node.kind !== "folder";
}

export function isPrefabInstance(
  actor: SceneActorView
): boolean {
  return actor.prefab !== undefined;
}

export function nodeComponents(
  node: SceneNodeView
): readonly SceneComponentView[] {
  return isSceneActor(node) ? node.components : [];
}
