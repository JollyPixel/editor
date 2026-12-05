// Import Third-party Dependencies
import { InvalidEntryError } from "@jolly-pixel/asset.common";

// Import Internal Dependencies
import type { SceneTreeReader } from "../tree/SceneTree.ts";
import { isSceneFolder } from "../tree/sceneNodes.ts";
import type {
  SceneCommand,
  SceneCommandAction,
  SceneComponentJSON,
  SceneComponentView,
  SceneEnvironmentView,
  SceneNodeView,
  ScenePlainActorView
} from "../types.ts";
import type { SceneBefore } from "./SceneBefore.ts";
import type { SceneCommandTarget } from "./SceneCommandTarget.ts";
import type { SceneValueRef } from "./SceneValueRef.ts";

export interface SceneStore {
  insert(nodes: readonly SceneNodeView[], beforeId: string | undefined): void;
  remove(id: string): void;
  move(
    id: string,
    parentId: string | null,
    beforeId: string | undefined
  ): void;
  updateNode(id: string, change: (node: SceneNodeView) => SceneNodeView): void;
  updateActor(id: string, change: (actor: ScenePlainActorView) => ScenePlainActorView): void;
  updateComponents(
    ownerId: string,
    change: (components: readonly SceneComponentView[]) => readonly SceneComponentView[]
  ): void;
  updateComponent(id: string, change: (component: SceneComponentView) => SceneComponentView): void;
  addComponent(
    actorId: string,
    component: SceneComponentJSON,
    beforeId: string | undefined
  ): void;
  removeComponent(actorId: string, id: string): void;
  changeEnvironment(environment: SceneEnvironmentView): void;
}

export interface SceneCommandSpec<TCommand extends SceneCommand> {
  slot?(tree: SceneTreeReader, command: TCommand): boolean;
  accepts(tree: SceneTreeReader, command: TCommand): boolean;
  apply(store: SceneStore, command: TCommand): void;
  before(tree: SceneTreeReader, command: TCommand): SceneBefore;
  writes(command: TCommand): SceneValueRef[] | null;
  conflicts?(command: TCommand, before: SceneBefore): SceneValueRef[];
  guards?(command: TCommand, before: SceneBefore): SceneValueRef[];
  created?(command: TCommand): SceneValueRef[];
  target(tree: SceneTreeReader, command: TCommand): SceneCommandTarget | null;
  invert(tree: SceneTreeReader, command: TCommand): SceneCommand[];
  label(command: TCommand, before: SceneBefore): string;
}

export type SceneCommandSpecs<TAction extends SceneCommandAction = SceneCommandAction> = {
  [TKey in TAction]: SceneCommandSpec<Extract<SceneCommand, { action: TKey; }>>;
};

export function noWrites(): null {
  return null;
}

export function nodeLabel(
  node: SceneNodeView | undefined,
  actorLabel: string,
  folderLabel: string
): string {
  return node !== undefined && isSceneFolder(node) ? folderLabel : actorLabel;
}

export function existing<T>(
  value: T | undefined,
  entry: string,
  id: string
): T {
  if (value === undefined) {
    throw new InvalidEntryError(entry, id, "is missing for a command the tree accepted");
  }

  return value;
}
