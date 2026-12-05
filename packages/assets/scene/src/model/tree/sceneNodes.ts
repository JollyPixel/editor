// Import Internal Dependencies
import type {
  SceneActorView,
  SceneComponentView,
  SceneNodeView
} from "../types.ts";

type FolderNode = { readonly kind: "folder"; };
type TemplateNode = { readonly kind: "template"; };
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

export function isSceneTemplate<TNode extends KindedNode>(
  node: TNode
): node is Extract<TNode, TemplateNode> {
  return node.kind === "template";
}

export function isPlainActor<TNode extends KindedNode>(
  node: TNode
): node is Exclude<TNode, FolderNode | TemplateNode> {
  return node.kind !== "folder" && node.kind !== "template";
}

export function isPrefabInstance(
  actor: SceneActorView
): boolean {
  return actor.prefab !== undefined;
}

export function isTemplateInstance(
  actor: SceneActorView
): boolean {
  return actor.template !== undefined;
}

export function isSceneInstance(
  actor: SceneActorView
): boolean {
  return isPrefabInstance(actor) || isTemplateInstance(actor);
}

export function nodeComponents(
  node: SceneNodeView
): readonly SceneComponentView[] {
  return isSceneActor(node) ? node.components : [];
}
