// Import Third-party Dependencies
import { InvalidEntryError } from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import { SCENE_KIND } from "../kinds.ts";
import {
  COMPONENT_DATA_MAX_LENGTH,
  fitsDataLimit,
  isPlainId
} from "../sceneLimits.ts";
import type {
  SceneActorPlacement,
  SceneActorView,
  SceneNodeView
} from "../types.ts";
import {
  isPrefabInstance,
  isSceneActor,
  isSceneFolder,
  isSceneTemplate
} from "./sceneNodes.ts";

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

export function findNodeListProblem(
  nodes: readonly SceneNodeView[],
  context: NodeListContext
): InvalidEntryError | null {
  const listed = new Map<string, SceneNodeView>();
  const componentIds = new Set<string>();
  for (const [index, node] of nodes.entries()) {
    const entry = nodeEntry(node);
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

    const problem = findTemplateProblem(node, (id) => listed.get(id) ?? context.node(id), context) ??
      findActorProblem(node, parent, context) ??
      findComponentProblem(node, componentIds, context);
    if (problem !== null) {
      return problem;
    }
  }

  return null;
}

function nodeEntry(
  node: SceneNodeView
): string {
  if (isSceneFolder(node)) {
    return "folder";
  }

  return isSceneTemplate(node) ? "template" : "actor";
}

function findTemplateProblem(
  actor: SceneActorView,
  find: (id: string) => SceneNodeView | undefined,
  context: NodeListContext
): InvalidEntryError | null {
  const { template } = actor;
  if (template === undefined) {
    return null;
  }
  if (actor.prefab !== undefined) {
    return new InvalidEntryError("actor", actor.id, "has both a prefab and a template");
  }
  if (template.scene !== undefined) {
    if (template.scene.kind !== SCENE_KIND) {
      return new InvalidEntryError("actor", actor.id, "has a template whose scene is not a scene");
    }

    return context.isOwnScene(template.scene.id) ?
      new InvalidEntryError("actor", actor.id, "names its own scene for a template") :
      null;
  }

  return findRootId(actor, find) === template.id ?
    new InvalidEntryError("actor", actor.id, "is an instance of the template that holds it") :
    null;
}

function findRootId(
  node: SceneNodeView,
  find: (id: string) => SceneNodeView | undefined
): string {
  let current = node;
  while (current.parentId !== null) {
    const parent = find(current.parentId);
    if (parent === undefined) {
      break;
    }
    current = parent;
  }

  return current.id;
}

function findActorProblem(
  actor: SceneActorView,
  parent: SceneNodeView | undefined,
  context: NodeListContext
): InvalidEntryError | null {
  if (actor.overrides !== undefined && actor.prefab === undefined && actor.template === undefined) {
    return new InvalidEntryError("actor", actor.id, "has overrides but no prefab or template");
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
