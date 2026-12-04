// Import Third-party Dependencies
import { InvalidEntryError } from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import { SCENE_KIND } from "../../asset/scene.ts";
import type {
  SceneActorPlacement,
  SceneActorView,
  SceneNodeView
} from "../../network/types.ts";
import {
  isPrefabInstance,
  isSceneActor,
  isSceneFolder
} from "./sceneNodes.ts";

// CONSTANTS
export const COMPONENT_DATA_MAX_LENGTH = 65_536;

export interface NodeListContext {
  node(id: string): SceneNodeView | undefined;
  hasComponent(id: string): boolean;
  isOuterParent(node: SceneNodeView, index: number): boolean;
  isOwnScene(sceneId: string): boolean;
}

function isAnchorWithoutParent(
  placement: Readonly<SceneActorPlacement>
): boolean {
  return placement.anchor !== undefined && placement.parentId === null;
}

export function fitsDataLimit(
  data: unknown
): boolean {
  return JSON.stringify(data).length <= COMPONENT_DATA_MAX_LENGTH;
}

export function isPlainId(
  id: string
): boolean {
  return !id.includes("/");
}

export function findNodeListProblem(
  nodes: readonly SceneNodeView[],
  context: NodeListContext
): InvalidEntryError | null {
  const listed = new Map<string, SceneNodeView>();
  const componentIds = new Set<string>();
  for (const [index, node] of nodes.entries()) {
    const entry = isSceneFolder(node) ? "folder" : "actor";
    if (context.node(node.id) !== undefined || listed.has(node.id)) {
      return new InvalidEntryError(entry, node.id, "is listed twice");
    }
    if (!isPlainId(node.id)) {
      return new InvalidEntryError(entry, node.id, "has a / in its id");
    }
    const listedParent = node.parentId === null ? undefined : listed.get(node.parentId);
    if (listedParent === undefined && !context.isOuterParent(node, index)) {
      return new InvalidEntryError(entry, node.id, `has no parent ${node.parentId} before it`);
    }
    const parent = listedParent ??
      (node.parentId === null ? undefined : context.node(node.parentId));
    if (parent !== undefined && isSceneActor(parent) && isPrefabInstance(parent)) {
      return new InvalidEntryError(entry, node.id, "is a child of a prefab instance");
    }
    listed.set(node.id, node);
    if (isSceneFolder(node)) {
      continue;
    }

    const problem = findActorProblem(node, parent, context) ??
      findComponentProblem(node, componentIds, context);
    if (problem !== null) {
      return problem;
    }
  }

  return null;
}

function findActorProblem(
  actor: SceneActorView,
  parent: SceneNodeView | undefined,
  context: NodeListContext
): InvalidEntryError | null {
  if (actor.overrides !== undefined && actor.prefab === undefined) {
    return new InvalidEntryError("actor", actor.id, "has overrides but no prefab");
  }
  if (isAnchorWithoutParent(actor)) {
    return new InvalidEntryError("actor", actor.id, "has an anchor but no parent");
  }
  if (actor.anchor !== undefined && parent !== undefined && isSceneFolder(parent)) {
    return new InvalidEntryError("actor", actor.id, "has an anchor but a folder parent");
  }
  if (actor.prefab !== undefined) {
    if (actor.prefab.kind !== SCENE_KIND) {
      return new InvalidEntryError("actor", actor.id, "has a prefab that is not a scene");
    }
    if (actor.components.length > 0) {
      return new InvalidEntryError("actor", actor.id, "is a prefab instance with components");
    }
    if (context.isOwnScene(actor.prefab.id)) {
      return new InvalidEntryError("actor", actor.id, "is an instance of its own scene");
    }
  }

  return null;
}

function findComponentProblem(
  actor: SceneActorView,
  componentIds: Set<string>,
  context: NodeListContext
): InvalidEntryError | null {
  for (const component of actor.components) {
    if (context.hasComponent(component.id) || componentIds.has(component.id)) {
      return new InvalidEntryError("component", component.id, "is listed twice");
    }
    if (!isPlainId(component.id)) {
      return new InvalidEntryError("component", component.id, "has a / in its id");
    }
    if (!fitsDataLimit(component.data)) {
      return new InvalidEntryError(
        "component",
        component.id,
        `has data over ${COMPONENT_DATA_MAX_LENGTH} characters`
      );
    }
    componentIds.add(component.id);
  }

  return null;
}
